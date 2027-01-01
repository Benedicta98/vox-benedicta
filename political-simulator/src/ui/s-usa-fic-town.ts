/** A fiktív város gazdasága, önkormányzata, iskolái és választásai: cégek, lakhatás, költségvetés, közbiztonság, helyi sajtó, tisztségek, időpontok, jelöltek, eredmények, helyi listák és pártok. */
import type { App } from '../app/app.ts';
import * as F from '../usa/fiction-view.ts';
import { table } from './charts.ts';
import { empty, note, num, select } from './kit.ts';
import { pageOf, part, usec } from './s-usa-bits.ts';
import { boxFirmEdit, boxFirmNew, boxPermit, boxSchool, boxSeat, boxShare, boxTax } from './s-usa-fic-box.ts';
import { chron, firm, line, nearTable, party, partyBg, provs, quarterTable, rows, sb, up, vb, vb2, who, whos, yearFig } from './s-usa-fic-kit.ts';
import { bar1, fig, p0, subnav } from './s-usa-kit.ts';
import { shares } from './s-usa-bits.ts';
import { type Child, h, type V } from './vdom.ts';

const SIM = (v: number): { v: number; b: 'sim' } => ({ v, b: 'sim' });
const charts = (a: App, id: string, L: readonly F.Series[]): Child => L.map((s) => h('div', { key: s.k }, yearFig(a, id + s.k, s)));
const pick = <T extends string>(a: App, key: string, L: readonly [T, string, (a: App) => Child][], label: string): Child => { const v = a.v<string>(key, L[0][0]), cur = L.find((x) => x[0] === v) ?? L[0]; return [subnav(a, key, L.map((x): [T, string] => [x[0], x[1]]), cur[0], label), h('div', { key: key + cur[0] }, cur[2](a))]; };

// ================================================================ gazdaság
export const tabEconomy = (a: App): Child => pick(a, 'fic.eco', [['firms', 'Cégek és munka', firms], ['home', 'Lakhatás', housing]], 'A gazdaság részei');
function firms(a: App): Child {
  const w = a.w!, s = a.v<string>('fic.f.s', ''), V = F.firms(w, s === '' ? {} : { s: +s as 0 })!, one = a.v<string>('fic.firm', ''), mx = Math.max(1, ...V.sectors.map((x) => x.staff.v));
  return [usec('work', 'Munka', null, rows(V.work)),
    h('section', { class: 'sec', key: 'sect' }, fig(a, 'fic.sect', ['Létszám ágazatonként a névvel követett helyi cégeknél ', sb('simulated')], { chart: shares(V.sectors.map((x) => ({ k: x.hu, n: x.hu, v: x.staff.v, val: x.staff.t })), mx), table: () => ({ head: ['Ágazat', 'Cég', 'Létszám', 'Ki nem szolgált kereslet', 'Nyitott hely'], rows: V.sectors.map((x) => [x.hu, x.firms, x.staff.t, x.gap.t, x.posts.t]) }), note: 'A táblázat a ki nem szolgált helyi keresletet és a névvel követett álláskeresőknek nyitott helyeket is mutatja.' })),
    h('div', { class: 'fr ufr' }, select(s, [['', 'Minden ágazat'], ...V.sectors.map((x, i): [string, string] => [String(i), up(x.hu)])], (v) => { a.ui['usa.p.fic.firms'] = 0; a.set('fic.f.s', v); }, 'Ágazat')),
    usec('firms', `${V.rows.length} névvel követett cég`, null, V.rows.length ? V.rows.map((r) => part(a, 'fic.fi.' + r.b, [r.n.v, h('small', { class: 'ficsm' }, `${r.sector.t} · ${r.staff.t}${r.home.v === 'a település' ? '' : ` · székhely: ${r.home.t}`}${r.seeking ? ' · eladó rész' : ''}${r.press ? ' · a helyi sajtó kiadója' : ''}`)], () => firmBody(a, r), r.b === one)) : empty('Ebben az ágazatban nincs névvel követett cég.')),
    boxFirmNew(a), V.events.length ? usec('ev', 'Cégek a krónikában', null, chron(a, 'firms', V.events)) : null];
}
function firmBody(a: App, r: F.FirmRowView): Child {
  const L = [r.n, r.sector, r.home, r.staff, r.k, r.d, r.z, r.m, ...(r.market ? [r.market] : []), ...(r.seeking ? [r.seeking] : [])]; return [rows(L), line('működik', `${r.since} óta`), h('h4', { class: 'uzt' }, 'Tulajdonosok'), r.owners.map((o, i) => h('div', { class: 'kv wrap uzk', key: i }, h('span', null, o.who ? who(a, o.who) : o.hu), h('b', null, o.q.t, h('small', null, vb2(o.own, o.q))))), line('itt dolgozó, névvel követett lakók', whos(a, r.known)), provs([...L, ...r.owners.flatMap((o) => [o.own, o.q])]), boxFirmEdit(a, r)];
}
function housing(a: App): Child {
  const V = F.housing(a.w!)!; return [usec('home', 'Lakáspiac', null, rows([...V.rows, V.permits])), charts(a, 'ho', V.series), usec('q', 'Negyedek', null, quarterTable(V.quarters)), usec('n', 'Szomszédos kitalált települések', null, nearTable(V.near)), boxPermit(a), V.events.length ? usec('ev', 'A krónikában', null, chron(a, 'home', V.events)) : null];
}

// ================================================================ város és iskola
export const tabCity = (a: App): Child => pick(a, 'fic.city', [['off', 'Tisztségek', offices], ['bud', 'Költségvetés', budget], ['sch', 'Iskolák', schools], ['saf', 'Közbiztonság és sajtó', safety]], 'A városvezetés részei');
const officeLi = (a: App, r: F.OfficeRow): V => h('div', { class: 'li uzo', key: r.of }, h('div', { class: 'm' }, h('small', null, r.hu), h('b', null, r.who ? who(a, r.who) : h('span', { class: 'dimt' }, 'betöltetlen')), h('small', null, [r.who ? `${r.by}, ${r.since} óta` : `${r.since} óta`, r.until ? `a megbízatás vége: ${r.until}` : '', r.next ? `következő választás: ${r.next}` : '', r.cands ? `jelöltek: ${r.cands}` : '', r.m ? (/^\d/.test(r.m.t) ? `különbség: ${r.m.t}` : r.m.t) : ''].filter(Boolean).join(' · '), ' ', sb(r.s, r.p))), r.party || r.list ? h('div', { class: 'e uze' }, r.party ? party(a, r.party) : null, r.list ? h('small', null, r.list) : null) : null);
function offices(a: App): Child {
  const V = F.offices(a.w!)!; return [usec('off', 'A település tisztségei', null, h('div', { class: 'list' }, V.rows.map((r) => officeLi(a, r))), note('A párt a lakó saját tagsága; a pártonkívüli választásokon a szavazólapon nem szerepel.')), usec('ab', 'Lakók településen túli tisztségben', sb('simulated'), V.above.length ? V.above.map((x) => line(who(a, x.who), x.office.hu)) : note('Most egyetlen lakó sem visel ilyen tisztséget.')),
    usec('rule', 'Választási szabályok', null, rows(V.rules), note('A szabályok a befogadó megye valós rendjéhez igazodnak; az alkalmazásuk erre a kitalált településre modellfeltevés.')), boxSeat(a), V.events.length ? usec('ev', 'A krónikában', null, chron(a, 'off', V.events)) : null];
}
const agenda = (L: readonly F.AgendaRow[]): Child => (L.length ? L.map((x) => h('div', { class: 'kv wrap uzk', key: x.k }, h('span', null, x.hu), h('b', null, x.p?.t ?? '–', x.due ? h('small', null, 'eléri a napirendi küszöböt') : null))) : note('Most nincs függő ügy.'));
function budget(a: App): Child {
  const V = F.budget(a.w!)!; return [usec('bud', 'Bevétel és adó', null, rows(V.rows)), h('section', { class: 'sec', key: 'ar' }, fig(a, 'fic.area', ['Működési kiadás és szolgáltatások ', sb('simulated')], { chart: h('div', null, V.areas.map((x) => h('div', { key: x.hu }, bar1([up(x.hu), h('small', { class: 'ficsm' }, `minősége ${x.ql.t}`)], SIM(x.share.v), Math.max(0.5, ...V.areas.map((q) => q.share.v)), p0, false)))), table: () => ({ head: ['Terület', 'A működési kiadás aránya', 'A szolgáltatás minősége (0–1)'], rows: V.areas.map((x) => [up(x.hu), x.share.t, x.ql.t]) }) })),
    usec('rul', 'Szabályok és szerződések', null, rows(V.rules)), charts(a, 'bu', V.series), usec('ag', 'A tanács előtt álló ügyek', sb('simulated'), agenda(V.agenda), note('A szám az ügy sürgőssége a mai állapotból. A tanács a küszöböt elérő ügyeket tárgyalja; nulla vagy negatív értéknél az ügy most nem sürget.')), V.votes.length ? usec('vt', 'A legutóbbi tanácsi szavazás', sb('simulated'), V.votes.map((x) => h('div', { class: 'kv', key: x.who.i }, h('span', null, who(a, x.who)), h('b', null, x.hu)))) : null,
    boxTax(a), boxShare(a), V.events.length ? usec('ev', 'A krónikában', null, chron(a, 'bud', V.events)) : null];
}
function schools(a: App): Child {
  const V = F.schools(a.w!)!; return [V.rows.map((r) => usec('s' + r.n.v, [r.n.v, r.open ? '' : ' (bezárt)'], vb(r.n), rows([r.pupils, r.q, r.levy, r.ten]))), usec('all', 'Az iskolák együtt', null, rows(V.all), line('iskolaigazgató', V.head ? who(a, V.head) : 'betöltetlen')), charts(a, 'sc', V.series),
    usec('board', 'Iskolaszék', null, h('div', { class: 'list' }, V.board.map((r) => officeLi(a, r)))), usec('ag', 'Az iskolaszék előtt álló ügyek', sb('simulated'), agenda(V.agenda)), boxSchool(a), V.events.length ? usec('ev', 'A krónikában', null, chron(a, 'sch', V.events)) : null];
}
function safety(a: App): Child {
  const w = a.w!, V = F.safety(w)!, P = F.press(w)!; return [usec('saf', 'Közbiztonság és bíróság', null, rows(V.rows), line('rendőrfőnök', V.chief ? who(a, V.chief) : 'betöltetlen'), line('települési bíró', V.judge ? who(a, V.judge) : 'betöltetlen'), note('Összesített mutatók: a modell egyedi ügyeket és érintetteket nem követ.')), charts(a, 'sa', V.series),
    usec('pr', 'Helyi sajtó', null, P.firm ? line('a helyi lap kiadója', firm(a, P.firm)) : line('a helyi lap kiadója', 'most nincs'), P.owners.map((o, i) => h('div', { class: 'kv wrap uzk', key: 'o' + i }, h('span', null, 'tulajdonos: ', o.who ? who(a, o.who) : o.hu), h('b', null, o.q.t, h('small', null, vb2(o.own, o.q))))), rows(P.rows)),
    usec('kn', 'A legismertebb helyi lakók', sb('simulated'), table({ head: ['Lakó', 'Ismertség', 'Bizalom'], rows: P.known.map((x) => [who(a, x.who), x.kn.t, x.tr.t]) })), P.events.length ? usec('ev', 'A kiadó a krónikában', null, chron(a, 'pr', P.events)) : null];
}

// ================================================================ választások
export const tabElections = (a: App): Child => pick(a, 'fic.el', [['cal', 'Időpontok és jelöltek', calendar], ['res', 'Eredmények', results], ['par', 'Pártok és helyi listák', parties]], 'A választások részei');
function calendar(a: App): Child {
  const w = a.w!, V = F.electionCalendar(w)!, C = F.candidates(w)!; return [usec('cal', 'Kiírt időpontok', sb('simulated'), V.rows.length ? h('div', { class: 'list' }, pageOf(a, 'fic.cal', V.rows, 15, (r, i) => h('div', { class: 'li', key: i }, h('div', { class: 'm' }, h('small', null, r.date), h('b', null, up(r.hu), r.of ? `: ${r.of.hu}` : ''), r.who || r.cands !== undefined ? h('small', null, r.who ? who(a, r.who) : `jelöltek száma: ${r.cands}`) : null)))) : note('Most nincs kiírt időpont.')),
    V.later.length ? usec('lat', 'Későbbi rendes választások', sb('assumption'), V.later.map((r) => h('div', { class: 'kv wrap uzk', key: r.d }, h('span', null, r.date), h('b', null, r.of.map((o) => o.hu).join(', ')))), note('A napok a mai szabályokból számolt időpontok.')) : null,
    usec('can', 'Jelöltek települési tisztségre', sb('simulated'), C.races.length ? C.races.map((r) => h('div', { key: r.office.of, class: 'uzq' }, h('h4', { class: 'uzt' }, up(r.office.hu)), h('p', { class: 'uza' }, [r.day ? `választás: ${r.day}` : '', r.file ? `a jelentkezés zárása: ${r.file}` : ''].filter(Boolean).join(' · ')), r.rows.length ? r.rows.map((x) => h('div', { class: 'cand', key: x.who.i }, h('b', null, who(a, x.who)), h('div', { class: 'kvs' }, party(a, x.party), x.list ? h('span', null, x.list) : null, x.inc ? h('span', null, 'hivatalban lévő') : null, h('span', null, 'ismertség', h('b', null, x.kn.t)), h('span', null, 'bizalom', h('b', null, x.tr.t)), h('span', null, 'kampánypénz (0–1)', h('b', null, x.m.t))))) : note('Még nincs jelölt.'))) : note('Most nincs folyamatban lévő települési választás.'), note('Várható eredményt a modell nem ad: az a tényleges szavazást fedné fel.')),
    usec('ab', 'Lakók településen túli versenyben', sb('simulated'), C.above.length ? C.above.map((x) => h('div', { class: 'li', key: x.who.i }, h('div', { class: 'm' }, h('b', null, who(a, x.who)), h('small', null, `${x.office.hu} · ${x.stage}${x.day ? ` · ${x.day}` : ''}`)), x.party ? h('div', { class: 'e uze' }, party(a, x.party)) : null)) : note('Most egyetlen lakó sem indul településen túli tisztségért.'))];
}
function results(a: App): Child {
  const V = F.results(a.w!)!, years = [...V.past].sort((p, q) => q.y - p.y), K = [...new Map(V.past.flatMap((y) => y.rows.map((r) => [r.party.id, r.party]))).values()];
  return [usec('res', 'Szimulált eredmények', sb('simulated'), V.rows.length ? pageOf(a, 'fic.res1', V.rows, 10, (r, i) => h('div', { class: 'uzq ficrs', key: `${r.d}${r.hu}${i}` }, h('h4', { class: 'uzt' }, up(r.hu), h('small', { class: 'ficsm' }, `${r.date}${r.pre ? ' · szimulált előtörténet' : ''}`)),
    r.rows.map((x, k) => h('div', { class: 'kv wrap uzk', key: k }, h('span', null, x.who ? who(a, x.who) : x.party ? party(a, x.party) : 'más jelölt'), h('b', null, r.alone ? '–' : x.v.t, x.county ? h('small', null, `a megyében ${x.county.t}`) : null))), r.alone ? note(up(r.alone) + '.') : h('p', { class: 'uza' }, [r.to ? `részvétel: ${r.to.t}` : '', r.m ? `különbség: ${r.m.t}` : ''].filter(Boolean).join(' · ')), r.note.length && !r.alone ? h('small', { class: 'why' }, r.note.map((t, k) => h('span', { key: k }, 'Ok: ', t))) : null)) : note('Még nem volt szavazás.')),
    years.length ? usec('past', 'A befogadó megye elnökválasztási eredményei', null, table({ head: ['Év', ...K.map((p) => p.n), 'Eredet'], rows: years.map((y) => [String(y.y), ...K.map((p) => y.rows.find((r) => r.party.id === p.id)?.v.t ?? '–'), vb(y.rows[0].v)]) }), note('A két nagy párt szavazataiból számolt arány a valós megyében; a kitalált településre nem vonatkozik adat.')) : null];
}
function parties(a: App): Child {
  const V = F.parties(a.w!)!; return [usec('ml', 'Helyi listák', sb('simulated'), V.lists.length ? V.lists.map((l) => h('div', { class: 'uzq', key: l.n }, h('h4', { class: 'uzt' }, l.n, l.party ? [' ', party(a, l.party)] : null), line('vezetője', who(a, l.head)), line('tagjai', whos(a, l.members)), line('alakult', l.since), line(l.seats.hu, l.seats.t), line(l.dry.hu, l.dry.t), l.reach ? line(l.reach.hu, l.reach.t) : null, l.pos.map((p) => line(p.hu, p.t)))) : note('Most nincs helyi lista. Listát három egyetértő, erős kapcsolattal rendelkező lakó alapíthat.')),
    usec('pt', 'A közéletben tevékeny lakók pártok szerint', sb('simulated'), V.parties.length ? V.parties.map((p) => h('div', { class: 'kv wrap uzk', key: p.party.id || '-' }, h('span', null, party(a, p.party)), h('b', null, whos(a, p.members), p.seats ? h('small', null, `települési tisztség: ${num(p.seats)}`) : null))) : note('Még egyetlen lakónak sincs pártja.')),
    h('section', { class: 'sec', key: 'ln' }, fig(a, 'fic.lean', 'A település várható pártmegoszlása a megyéé mellett', { chart: h('div', null, V.lean.map((p) => h('div', { key: p.party.id }, h('h4', { class: 'uh4' }, party(a, p.party)), shares([{ k: 't', n: 'település', v: p.town.v, val: p.town.t, col: partyBg(a, p.party) }, { k: 'c', n: 'megye', v: p.county.v, val: p.county.t, col: partyBg(a, p.party) }], 1)))), table: () => ({ head: ['Párt', 'Település', 'Megye'], rows: V.lean.map((p) => [p.party.n, p.town.t, p.county.t]) }) }), V.lean[0] ? [h('p', { class: 'uza' }, 'Település: ', vb(V.lean[0].town), ' Megye: ', vb(V.lean[0].county)), provs(V.lean.map((p) => p.town))] : null), V.events.length ? usec('ev', 'A krónikában', null, chron(a, 'par', V.events)) : null];
}
