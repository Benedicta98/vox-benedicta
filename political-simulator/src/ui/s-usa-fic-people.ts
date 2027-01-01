/**
 * A fiktív város lakói, családjai és kapcsolatai. Nagykorú és 18 év alatti lakónak külön lapja van: a 18 év alattién csak az iskola, a család, a barátság és a lakóhely áll (`KidCard`), és a listák közéleti, vagyoni szűrői őt kihagyják.
 */
import type { App } from '../app/app.ts';
import * as F from '../usa/fiction-view.ts';
import { table } from './charts.ts';
import { btn, empty, note, num, select, stat } from './kit.ts';
import { pageOf, part, usec } from './s-usa-bits.ts';
import { chron, firm, goFic, ini, line, offices, one, party, provs, rows, sb, up, vb, vb2, who, whos, yearFig } from './s-usa-fic-kit.ts';
import { boxTie, boxWealth } from './s-usa-fic-box.ts';
import { pidOf } from './s-usa-fic-logic.ts';
import { AXIS_ENDS, axisRow, badge, bar1, goPerson, n2, subnav } from './s-usa-kit.ts';
import { type Child, h, type V } from './vdom.ts';

const SIM = (v: number): { v: number; b: 'sim' } => ({ v, b: 'sim' });
// ================================================================ lista
export function tabResidents(a: App): Child {
  const w = a.w!, id = a.v<string>('fic.who', ''); if (id) return [h('div', { class: 'uzbk', key: 'bk' }, btn('Vissza a lakókhoz', () => a.set('fic.who', ''), { ico: 'left', kind: 'ghost' })), h('div', { key: 'c-' + id }, card(a, id))];
  const q = a.v<string>('fic.r.q', ''), fam = a.v<string>('fic.r.fam', ''), at = a.v<string>('fic.r.at', ''), grp = a.v<string>('fic.r.g', ''), role = a.v<string>('fic.r.role', ''), pa = a.v<string>('fic.r.p', '*'), by = a.v<string>('fic.r.by', 'name'), set = (k: string) => (v: string): void => { a.ui['usa.p.fic.res'] = 0; a.set(k, v); };
  const P = F.parties(w)!.parties, f: F.ResidentFilter = { ...(q.trim() ? { q } : {}), ...(fam ? { fam } : {}), ...(at ? { at: at as 'town' } : {}), ...(grp ? { group: grp as 'adult' } : {}), ...(role ? { role: role as 'office' } : {}), ...(pa !== '*' ? { party: pa } : {}), by: by as 'name' }, L = F.residents(w, f)!, A = F.archive(w)!, grown = !!role || pa !== '*' || by === 'known' || by === 'wealth';
  return [h('label', { class: 'field uzfs' }, h('span', null, 'Keresés név szerint'), h('input', { type: 'search', value: q, autocomplete: 'off', oninput: (e: Event) => set('fic.r.q')((e.target as HTMLInputElement).value) })),
    h('div', { class: 'uzff ficff' }, [select(grp, [['', 'Minden korosztály'], ['adult', 'Nagykorúak'], ['kid', '18 év alattiak']], set('fic.r.g'), 'Korosztály'), select(fam, [['', 'Minden család'], ...L.groups.map((g): [string, string] => [g.h, g.n])], set('fic.r.fam'), 'Család'), select(at, [['', 'Bárhol él'], ['town', 'A településen él'], ['away', 'Máshol él']], set('fic.r.at'), 'Lakóhely'), select(role, [['', 'Bármilyen szerep'], ['office', 'Tisztséget visel'], ['cand', 'Jelölt'], ['public', 'Részt vesz a közéletben'], ['owner', 'Cégtulajdonos'], ['list', 'Helyi lista tagja']], set('fic.r.role'), 'Szerep'),
      select(pa, [['*', 'Bármely párt'], ...P.map((p): [string, string] => [p.party.id, p.party.n + (p.party.fic ? ' (fiktív)' : '')])], set('fic.r.p'), 'Párt'), select(by, [['name', 'Név szerint'], ['age', 'Kor szerint, az idősebb elöl'], ['known', 'Helyi ismertség szerint'], ['wealth', 'Vagyon szerint']], set('fic.r.by'), 'Sorrend')].map((x, i) => h('div', { class: 'fld', key: i }, x))),
    grown ? note('Ez a szűrés vagy sorrend csak nagykorúakra értelmezett, ezért a 18 év alattiak most nem szerepelnek.') : null,
    usec('res', `${num(L.rows.length)} lakó a ${num(L.all)} névvel követettből`, null, L.rows.length ? h('div', { class: 'list' }, pageOf(a, 'fic.res', L.rows, 25, (r) => ('kid' in r ? kidLi(a, r) : adultLi(a, r)))) : empty('A szűrésnek egy lakó sem felel meg.')),
    A.rows.length ? part(a, 'fic.arch', `Korábbi lakók (${num(A.rows.length)})`, () => h('div', { class: 'list' }, pageOf(a, 'fic.arch', A.rows, 20, (r) => h('div', { class: 'li', key: r.who.i }, h('div', { class: 'm' }, h('b', null, who(a, r.who)), r.fam ? h('small', null, `${r.fam.v} család`) : null))))) : null,
    note('A település többi lakosa névtelen, őket korcsoportonként számolja a modell. Minden név kitalált szereplőé.')];
}
const li = (a: App, x: F.Who, sub: Child, end?: Child): V => h('div', { class: 'li uzo', key: x.i }, ini(x), h('div', { class: 'm' }, h('b', null, who(a, x)), sub), end ? h('div', { class: 'e uze' }, end) : null);
const kidLi = (a: App, r: F.KidRow): V => li(a, r.who, [h('small', null, `${r.who.age} éves · ${r.school.t}`), h('small', null, [r.fam ? `${r.fam.v} család` : '', `lakóhely: ${r.home.t}`].filter(Boolean).join(' · '))]);
const adultLi = (a: App, r: F.AdultRow): V => li(a, r.who, [h('small', null, `${r.who.age} éves · ${r.work.t}`), h('small', null, [r.fam ? `${r.fam.v} család` : '', `lakóhely: ${r.home.t}`].filter(Boolean).join(' · ')), r.offices.length ? h('small', null, `tisztsége: ${offices(r.offices)}`) : null, r.runs.length ? h('small', null, `jelölt: ${offices(r.runs)}`) : null, r.list ? h('small', null, `helyi lista: ${r.list}`) : null], [r.party ? h('small', { key: 'p' }, party(a, r.party)) : null, h('small', { key: 'k' }, `ismertség ${r.kn.t}`), a.v<string>('fic.r.by', '') === 'wealth' ? h('small', { key: 'w' }, r.w.t) : null]);

// ================================================================ személyi lap
function card(a: App, id: string): Child { const c = F.residentCard(a.w!, id); return !c ? empty('Ez a lakó már nem szerepel a nyilvántartásban.') : 'kid' in c ? kidCard(a, c) : 'gone' in c ? goneCard(a, c) : adultCard(a, c); }
const head = (x: F.Who, sub: Child, me = false): V => h('div', { class: 'uhead' }, ini(x), h('div', null, h('h3', null, x.n), h('div', { class: 'pr' }, h('span', { class: 'ub fic' }, x.mark), sb(x.s), x.kid ? h('span', { class: 'ub' }, '18 év alatti') : null, me ? h('span', { class: 'ub me' }, 'te') : null), h('small', null, sub)));
const kinLine = (a: App, hu: string, L: readonly F.Who[]): Child => (L.length ? line(hu, whos(a, L)) : null);
/** 18 év alatti lakó: kizárólag iskola, család, barátság, lakóhely és a rá vonatkozó családi bejegyzések. */
function kidCard(a: App, c: F.KidCard): Child {
  const f = c.family; return [head(c.who, `${c.who.age} éves`), rows([c.born, c.school, c.home]), provs([c.born, c.school, c.home]),
    usec('kin', 'Család', null, f.fam ? line('család', f.fam.t, vb(f.fam)) : null, kinLine(a, 'szülők', f.parents), kinLine(a, 'nevelőszülők', f.steps), kinLine(a, 'testvérek', f.siblings), kinLine(a, 'nagyszülők', f.grand), f.guardian ? line('gyám', who(a, f.guardian)) : null, kinLine(a, 'akikkel együtt él', f.household)),
    usec('fri', 'Akikkel jó a viszonya', sb('simulated'), c.friends.length ? c.friends.map((t) => h('div', { class: 'kv wrap uzk', key: t.who.i }, h('span', null, who(a, t.who)), h('b', null, t.hu))) : note('Nincs nyilvántartott kapcsolat.')),
    c.events.length ? usec('ev', 'A krónikában', null, chron(a, 'k' + c.who.i, c.events)) : null, note('18 év alatti lakóról a modell csak az iskoláját, a családját, a barátságait és a lakóhelyét követi.')];
}
function goneCard(a: App, c: F.GoneCard): Child {
  return [head(c.who, 'korábbi lakó'), c.fam ? line('család', c.fam.t, vb(c.fam)) : null, c.years ? line(c.years.hu, c.years.t, vb(c.years)) : null, c.stations.length ? usec('st', 'Életút', null, stations(c.stations)) : null, c.children.length ? line('gyermekei', whos(a, c.children)) : null, note('Az archívum a korábbi lakókról csak a nevet, a családot és legfeljebb három állomást őriz.')];
}
const stations = (L: readonly F.StationRow[]): V => h('div', { class: 'upath' }, L.map((s, i) => h('div', { key: i }, h('b', null, s.t), h('small', null, `${s.date} `, sb(s.s), s.pre ? ' előtörténet' : ''))));
function adultCard(a: App, c: F.AdultCard): Child {
  const pid = pidOf(a.w!, c.who.i), f = c.family, b = [c.born, c.edu, ...(c.study ? [c.study] : []), c.work, c.state, c.home, ...c.housing];
  return [head(c.who, [`${c.who.age} éves · ${c.public.t}`, c.offices.length ? ` · ${offices(c.offices)}` : ''], !!c.me),
    h('div', { class: 'acts', key: 'a' }, c.me ? btn('Saját lakó: döntések', () => goFic(a, 'me'), { kind: 'pri' }) : null, pid ? btn('Országos politikusi lapja', () => goPerson(a, pid), { ico: 'right' }) : null),
    h('div', { class: 'stats', key: 's' }, stat('Helyi ismertség', c.kn.t), stat('Bizalom', c.tr.t), stat('Nettó vagyon', c.w.t), c.fame ? stat('Ismertség a településen túl', c.fame.t) : null), h('p', { class: 'uza', key: 'sb' }, 'Ezek az értékek: ', vb(c.kn)),
    usec('dat', 'Adatok', null, rows(b), provs(b)),
    c.offices.length || c.runs.length || c.party || c.list ? usec('pub', 'Közélet', sb('simulated'), c.offices.length ? line('tisztsége', offices(c.offices)) : null, c.runs.length ? line('jelölt', offices(c.runs)) : null, c.party ? line('párt', party(a, c.party)) : null, c.current ? line('áramlat a pártban', c.current) : null, c.list ? line('helyi lista', [c.list.n, h('small', null, 'vezetője: ', who(a, c.list.head))]) : null) : null,
    c.shares.length ? usec('sh', 'Cégrészek', null, c.shares.map((s) => line(firm(a, s.firm), [s.q.t, h('small', null, `a rész saját tőkéje ${s.value.t}`)], vb2(s.own, s.q)))) : null,
    usec('kin', 'Család', null, f.fam ? line('család', f.fam.t, vb(f.fam)) : null, f.partner ? line(f.pair?.t ?? 'párkapcsolat', who(a, f.partner), f.pair ? vb(f.pair) : null) : null, kinLine(a, 'gyermekei', f.children), kinLine(a, 'szülők', f.parents), kinLine(a, 'nevelőszülők', f.steps), kinLine(a, 'testvérek', f.siblings), kinLine(a, 'nagyszülők', f.grand), kinLine(a, 'gyámoltjai', f.wards)),
    c.ties.length ? part(a, 'fic.tie', `Kapcsolatok (${c.ties.length})`, () => [pageOf(a, 'fic.t.' + c.who.i, c.ties, 12, (t) => h('div', { class: 'kv wrap uzk', key: t.who.i }, h('span', null, who(a, t.who), h('small', { class: 'ficsm' }, t.kinds.join(', '))), h('b', null, t.v.t))), note('A kapcsolat erőssége −1 (ellenséges) és 1 (szoros) közötti szimulált érték.')], true, sb('simulated')) : null,
    c.stations.length ? usec('st', 'Életút', null, stations(c.stations)) : null,
    part(a, 'fic.tr', 'Jellemrajz', () => [h('p', { class: 'uza' }, up(c.traitsHu), '. ', one(c.traits)), c.traits.map((t) => h('div', { key: t.hu }, bar1([up(t.hu), one(c.traits) ? null : [' ', vb(t)]], SIM(t.v), 1, n2, false))), provs(c.traits), note('A vonások 0–1 közötti értékek, 0,5 a semleges. Kitalált szereplő modellbeli jellemzői.')]),
    part(a, 'fic.pos', 'Politikai irány', () => c.pos.map((p, i) => h('div', { key: i }, axisRow(up(p.hu.replace('saját irány: ', '')), AXIS_ENDS[i], SIM(p.v), undefined, '', false))), false, badge('sim')),
    c.events.length ? usec('ev', 'A krónikában', null, chron(a, 'r' + c.who.i, c.events)) : null];
}

// ================================================================ családok és kapcsolatok
type FamSub = 'rank' | 'rel' | 'net';
export function tabFamilies(a: App): Child {
  const s = a.v<FamSub>('fic.fam', 'rank'), cur: FamSub = ['rank', 'rel', 'net'].includes(s) ? s : 'rank'; return [subnav(a, 'fic.fam', [['rank', 'Befolyás'], ['rel', 'Családok viszonya'], ['net', 'Lakók kapcsolatai']], cur, 'Családok és kapcsolatok'), h('div', { key: 'fm-' + cur }, cur === 'rank' ? ranking(a) : cur === 'rel' ? pairs(a) : ties(a))];
}
function ranking(a: App): Child {
  const V = F.families(a.w!)!, mx = Math.max(0.05, ...V.rows.map((r) => r.inf.v)); return [usec('rank', 'Befolyásos családok', sb('simulated'), V.rows.map((r) => h('div', { key: 'b' + r.h }, bar1([r.rank ? `${r.rank}. ` : '', r.n.v], SIM(r.inf.v), mx, () => r.inf.t, false))), note(V.note)),
    V.rows.map((r) => part(a, 'fic.fm.' + r.h, `${r.n.v} család${r.rank ? '' : ' (most nincs a rangsorban)'}`, () => familyBody(a, r), false, vb(r.n))), V.over.length ? V.over.map((s) => h('div', { key: s.k }, yearFig(a, 'ov' + s.k, s))) : null, boxWealth(a)];
}
function familyBody(a: App, r: F.FamilyRow): Child {
  return [table({ head: ['A befolyás része', 'Az évi rangsorban', 'A mai állapotból'], rows: [...r.parts.map((p, i) => [up(p.hu), p.t, r.nowParts[i].t]), ['Összesen', r.inf.t, r.now.t]] }), rows([...(r.peak ? [r.peak] : []), r.wealth, ...(r.unnamed ? [r.unnamed] : [])]), r.since ? line('a rangsorban', `${r.since} óta`) : null, r.fading ? line('a befolyása a küszöb alatt', `${r.fading} óta`) : null,
    line('névvel követett tagok', whos(a, r.members, 'nincs élő, névvel követett tagja')), r.firms.length ? line('cégrészek', r.firms.map((x) => h('span', { key: x.firm.b, class: 'ficbl' }, firm(a, x.firm), ` ${x.q.t}`))) : null, r.offices.length ? line('tisztségek', r.offices.map((x, i) => h('span', { key: i, class: 'ficbl' }, who(a, x.who), ` ${x.office.hu}`))) : null,
    r.over ? yearFig(a, 'fam' + r.h, r.over) : note('Évi befolyási sor akkor indul, amikor a család bekerül a rangsorba.'), r.events.length ? chron(a, 'f' + r.h, r.events) : null];
}
function pairs(a: App): Child {
  const V = F.relations(a.w!)!, main = a.v('fic.rel.all', false), L = V.pairs.filter((p) => main || p.main); return [h('div', { class: 'fr ufr' }, select(main ? 'all' : 'main', [['main', 'A település öt fő családja'], ['all', 'Minden kapcsolatban álló család']], (v) => a.set('fic.rel.all', v === 'all'), 'Családok köre')),
    usec('rel', `${L.length} családpár`, sb('simulated'), L.length ? table({ head: ['Családpár', 'Viszony', 'Barát', 'Vetélytárs', 'Szövetséges', 'Közös pár, cég'], rows: L.map((p) => [`${p.an} – ${p.bn}`, p.v.t, p.friends, p.rivals, p.allies, h('span', null, p.couples.map((c, i) => h('span', { key: 'c' + i, class: 'ficbl' }, who(a, c.a), ' és ', who(a, c.b))), p.firms.map((f) => h('span', { key: f.b, class: 'ficbl' }, firm(a, f))), p.couples.length + p.firms.length ? null : '–')]) }) : note('Nincs ilyen családpár.'), note('A viszony a nagykorú tagok kapcsolatainak ismertséggel súlyozott átlaga, −1 és 1 között. A barát, vetélytárs és szövetséges oszlop a két család tagjai közötti kapcsolatok száma.')),
    L.filter((p) => p.top.length).map((p) => part(a, `fic.pp.${p.a}.${p.b}`, `${p.an} – ${p.bn}: legerősebb kapcsolatok`, () => p.top.map((t, i) => h('div', { class: 'kv wrap uzk', key: i }, h('span', null, who(a, t.a), ' – ', who(a, t.b), h('small', { class: 'ficsm' }, t.kinds.join(', '))), h('b', null, t.v.t))))), boxTie(a)];
}
function ties(a: App): Child {
  const w = a.w!, fam = a.v<string>('fic.net.f', ''), kind = a.v<string>('fic.net.k', ''), V = F.relations(w, fam ? { fam } : {})!, M = new Map(V.people.nodes.map((n) => [n.who.i, n.who])), K = [...new Set(V.people.edges.flatMap((e) => e.kinds))].sort((p, q) => p.localeCompare(q, 'hu')), E = V.people.edges.filter((e) => !kind || e.kinds.includes(kind)).sort((p, q) => Math.abs(q.v) - Math.abs(p.v)), set = (k: string) => (v: string): void => { a.ui['usa.p.fic.net'] = 0; a.set(k, v); };
  return [h('div', { class: 'fr ufr' }, select(fam, [['', 'Minden család'], ...F.residents(w)!.groups.map((g): [string, string] => [g.h, g.n])], set('fic.net.f'), 'Család'), select(kind, [['', 'Minden kapcsolat'], ...K.map((k): [string, string] => [k, up(k)])], set('fic.net.k'), 'Kapcsolat fajtája')),
    usec('net', `${num(E.length)} kapcsolat ${num(V.people.nodes.length)} lakó között`, sb('simulated'), E.length ? h('div', { class: 'list' }, pageOf(a, 'fic.net', E, 25, (e) => h('div', { class: 'kv wrap uzk', key: e.a + e.b }, h('span', null, who(a, M.get(e.a)!), ' – ', who(a, M.get(e.b)!), h('small', { class: 'ficsm' }, e.kinds.join(', '))), h('b', null, num(e.v, 2))))) : note('Nincs ilyen kapcsolat.'), note('A legerősebb kapcsolatok állnak elöl; az erősség −1 és 1 közötti érték. 18 év alatti lakónál csak család és barátság szerepel.')), boxTie(a)];
}
