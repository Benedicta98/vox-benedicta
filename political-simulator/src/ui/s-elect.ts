/** Választások: naptár, állás, pártok, eredmények, rendszer. Társadalom: csoportok, közérzet, népesedés. */
import { isResidual, residualId } from '../world/residual.ts';
import type { App } from '../app/app.ts';
import type { Page } from './shell.ts';
import { type Child, h, type V } from './vdom.ts';
import { btn, dot, empty, kv, meter, note, num, pct, row, sec, stat, tabs, trend } from './kit.ts';
import { bars, CAT, figure, lineChart, seriesTable, type Ser } from './charts.ts';
import { fmtDate } from '../core/calendar.ts';
import { upcoming, type Upcoming } from '../politics/calendar.ts';
import { seatsOf } from '../game/context.ts';
import { KIND } from './s-media.ts';
import { electionCentre, openElection } from './s-election.ts';
import { electoralSec, pollChart } from './s-world.ts';
import { last, len, overYear } from '../tv/talk.ts';
import { GROUPS, ISSUES } from '../gov/policies.ts';
import { topIssues } from '../politics/campaign.ts';
import { ROW } from '../world/data.ts';
import { datedElections } from '../world/chronicle.ts';
import { estimatedSeats, turnoutKnown } from '../world/election-src.ts';
import { L } from '../i18n/ui.ts';

/** „412 nap múlva”, „3 hónap múlva”, „2,4 év múlva” */
export const until = (left: number): string => (left <= 0 ? 'ma' : left === 1 ? 'holnap' : left < 90 ? `${left} nap múlva` : left < 730 ? `${Math.round(left / 30.4375)} hónap múlva` : `${num(left / 365.25, 1)} év múlva`);
const KIND_OF: Record<Upcoming['kind'], string> = { parliament: KIND.parliament, ep: 'Európai parlamenti választás', local: KIND.local, president: KIND.president, upper: 'Felsőházi választás' };

function calendar(a: App): Child {
  const w = a.w!, n = w.nation, c = w.countries[n.id], up = upcoming(w), cam = n.campaign, done = [...n.elections].reverse().slice(0, 4), hun = n.id === 'HUN', dated = new Set(datedElections(w));
  const what = (u: Upcoming): string => (u.kind === 'parliament' ? `${c.inst.lower.name}: ${num(c.inst.lower.seats)} hely${u.withHead ? '; az elnökről is ekkor döntenek' : ''}${!hun && c.inst.upper && (c.inst.rules?.upper?.mode === 'with_lower' || c.inst.rules?.upper?.mode === 'staggered') ? `; ${c.inst.upper.name}${c.inst.rules.upper.mode === 'staggered' ? ' egy része' : ''} is` : ''}` : u.kind === 'ep' ? 'az ország európai parlamenti képviselői' : u.kind === 'local' ? (hun ? '3177 település, a vármegyei közgyűlések és a főváros' : 'a térségek vezetése') : u.kind === 'upper' ? `${c.inst.upper?.name ?? 'felsőház'}: a helyek egy részének megújítása` : u.by === 'people' ? `${c.inst.head.title}: közvetlen választás${c.inst.rules?.head.runoff ? `, szükség esetén második forduló ${c.inst.rules.head.runoff} nappal később` : ''}` : `${c.inst.head.title}: ${c.inst.rules?.head.body ? `${c.inst.rules.head.body} választja` : 'a parlament választja'}`);
  if (!up.length) return empty('Ebben az országban nincs versengő választás.');
  return [h('div', { class: 'stats' }, stat('Következő választás', fmtDate(up[0].day, 'hu', true), `${KIND_OF[up[0].kind].toLowerCase()} · ${until(up[0].day - w.day)}`), stat('Kampány', cam ? 'zajlik' : 'nincs', cam ? `${KIND[cam.kind].toLowerCase()}, ${until(cam.election - w.day)}` : 'a választás előtt nyolc, illetve hat héttel indul')),
    sec('Kitűzött választások', h('div', { class: 'list' }, up.map((u) => h(u.kind === 'local' && hun ? 'button' : 'div', { key: u.kind, class: 'li', type: u.kind === 'local' && hun ? 'button' : undefined, onclick: u.kind === 'local' && hun ? () => a.go('local', { 'tab.local': 'ov' }) : undefined }, h('span', { class: 'm' }, h('b', null, KIND_OF[u.kind]), h('small', null, what(u))), h('span', { class: 'e' }, h('b', null, fmtDate(u.day, 'hu', true)), until(u.day - w.day)))), note('A napok ugyanabból a szabályból származnak, amely szerint a játék a választást megtartja. A parlamenti választás napja előrehozott választáskor megváltozik.'))),
    sec('Legutóbbi választások', done.length ? h('div', { class: 'list' }, done.map((e) => { const ev = e.kind === 'president' && Object.keys(e.seats).length ? Object.entries(e.seats).sort((p, q) => q[1] - p[1])[0] : null, top = ev ?? Object.entries(e.list).sort((p, q) => q[1] - p[1])[0], P = top && (e.names?.[top[0]] ?? [n.parties.find((x) => x.id === top[0])?.short ?? top[0], '']); return h('button', { key: e.id, type: 'button', class: 'li', onclick: () => openElection(a, e) }, h('span', { class: 'm' }, h('b', null, `${KIND[e.kind]}, ${dated.has(e) ? fmtDate(e.day, 'hu', true) : L('a napja nincs betöltve', 'date not loaded')}`), h('small', null, `${e.simulated ? L('szimulált eredmény', 'simulated result') : estimatedSeats(e) ? L('becsült kiinduló adat', 'estimated starting data') : L('dokumentált eredmény', 'documented result')} · ${turnoutKnown(e) ? `${L('részvétel', 'turnout')} ${pct(e.turnout, 0)}` : L('részvétel: nincs adat', 'turnout: no data')}`)), P ? h('span', { class: 'e' }, h('b', null, P[0]), ev ? `${ev[1]} elektor` : pct(top[1])) : null); })) : empty('Ebben a játszmában még nem volt választás.'))];
}
function standing(a: App): Child {
  const w = a.w!, n = w.nation, poll = n.polls[n.polls.length - 1], rows = poll ? Object.entries(poll.shares).filter(([p, v]) => v > 0.012 && !residualId(n.parties, p)).sort((x, y) => y[1] - x[1]).slice(0, 8) : [];
  return [poll ? sec('Friss közvélemény-kutatás', bars(rows.map(([p, v]) => { const P = n.parties.find((x) => x.id === p); return { name: P?.short ?? p, color: P?.color ?? '#777', v, val: pct(v), on: () => a.go('party', { partySel: p }) }; }), Math.max(...rows.map((r) => r[1]), 0.4), n.electoral.threshold || undefined), note(`${poll.house}, ${fmtDate(poll.day, 'hu', true)}, ${num(poll.n)} fő, biztos szavazó pártválasztók. A bizonytalanok aránya ${pct(poll.undecided, 0)}. A jel a bejutási küszöböt mutatja. A játék kutatása szimuláció, nem valós felmérés és nem előrejelzés.`)) : empty('Még nem készült közvélemény-kutatás.'), len(n, 'gdp') > 2 ? sec('', pollChart(a)) : null];
}
function partyList(a: App): Child {
  const w = a.w!, n = w.nation, ps = n.parties.filter((p) => p.active && !isResidual(p)).sort((x, y) => (n.support[y.id] ?? 0) - (n.support[x.id] ?? 0)), gov = new Set(n.government?.parties ?? []), tot = n.mps.length;
  return [h('div', { class: 'list' }, ps.map((p) => h('button', { key: p.id, type: 'button', class: 'li', onclick: () => a.go('party', { partySel: p.id }) }, dot(p.color), h('span', { class: 'm' }, h('b', null, p.name), h('small', null, `${n.actors[p.leader]?.name ?? 'nincs elnöke'}${gov.has(p.id) ? ' · kormányon' : ''}${w.player?.party === p.id ? ' · a te pártod' : ''}`)), h('span', { class: 'e' }, h('b', null, pct(n.support[p.id] ?? 0)), `${seatsOf(n, p.id)} hely`)))), note(`A parlamentben ${num(tot)} hely van. A támogatottság a pártválasztók körében értendő.`)];
}
export function elections(a: App): Page {
  const w = a.w!, tab = a.v<string>('tab.elections', 'cal'), up = upcoming(w)[0];
  return { title: 'Választások', sub: up ? `Következő: ${KIND_OF[up.kind].toLowerCase()}, ${fmtDate(up.day, 'hu', true)}` : 'Nincs kitűzött választás', tabs: tabs([['cal', 'Naptár'], ['poll', 'Állás'], ['par', 'Pártok'], ['res', 'Eredmények'], ['sys', 'Rendszer']], tab, (x) => a.set('tab.elections', x)),
    body: tab === 'poll' ? standing(a) : tab === 'par' ? partyList(a) : tab === 'res' ? electionCentre(a) : tab === 'sys' ? [electoralSec(a), w.nation.id === 'HUN' ? sec('Önkormányzati választás', note('Ötévente, 2024 óta az európai parlamenti választással egy napon. A szabályok a hivatalos eredmények újraszámolásával ellenőrzöttek.'), h('div', { class: 'acts' }, btn('Az önkormányzati szabályok', () => a.go('local', { 'tab.local': 'rule' }), { small: true, ico: 'town' }))) : null] : calendar(a) };
}

// ---------- társadalom ----------
function groups(a: App): Child {
  const n = a.w!.nation; return [h('div', { class: 'list' }, n.groups.map((g) => { const top = Object.entries(g.salience).sort((x, y) => y[1] - x[1]).slice(0, 2).map(([i]) => ISSUES[i as 'jobs']); return h('div', { key: g.id, class: 'li' }, h('span', { class: 'm' }, h('b', null, GROUPS[g.id].charAt(0).toUpperCase() + GROUPS[g.id].slice(1)), h('small', null, `a választók ${pct(g.size, 0)}-a · részvétel ${pct(g.turnout, 0)} · fő gondjuk: ${top.join(', ')}`), h('div', { style: 'margin-top:6px' }, meter(g.sat / 100))), h('span', { class: 'e' }, h('b', null, num(g.sat)), 'elégedettség')); })), note('Kitalált, összesített társadalmi modell: a csoportok mérete és beállítottsága a játék paramétere, nem felmérés. Egyes emberekről semmilyen adat nem szerepel benne.')];
}
function mood(a: App): Child {
  const w = a.w!, n = w.nation, c = w.countries[w.focus], S = n.series, ser: Ser[] = [{ name: 'Elégedettség', color: CAT[0], v: S.v.sat ?? [] }, { name: 'A kormány elfogadottsága', color: CAT[1], v: S.v.approval ?? [] }, { name: 'Intézményi bizalom', color: CAT[2], v: (S.v.trust ?? []).map((x) => x * 100) }], d = (k: string, sc = 1): V => trend((last(n, k) - last(n, k, 12)) * sc, 1, `${num((last(n, k) - last(n, k, 12)) * sc, 1)} ${overYear(n)}`, 0.5);
  return [h('div', { class: 'stats' }, stat('Elégedettség', num(n.satisfaction), d('sat')), stat('A kormány elfogadottsága', num(n.approval), d('approval')), stat('Intézményi bizalom', num(c.eco.trust * 100), d('trust', 100))),
    len(n, 'sat') > 2 ? sec('', figure('Közérzet százas skálán', { legend: ser.map((s) => [s.name, s.color]), chart: lineChart({ series: ser, from: S.from, unit: '', h: 180, marks: n.elections.filter((e) => e.kind === 'parliament').map((e) => ({ day: e.day, label: 'választás' })) }), table: seriesTable(ser, S.from, 1, ''), open: a.v('t.mood', false), toggle: () => a.set('t.mood', !a.v('t.mood', false)) })) : null,
    sec('Ami a választókat most foglalkoztatja', topIssues(n).slice(0, 6).map((i) => { const s = n.groups.reduce((x, y) => x + y.size * y.salience[i], 0); return row(ISSUES[i], s * 4, num(n.perf[i] * 100)); }), note('A sáv a téma súlyát, a szám a terület állapotát mutatja százas skálán.')),
    sec('Területek állapota', topIssues(n).map((i) => row(ISSUES[i], n.perf[i], num(n.perf[i] * 100))))];
}
function demography(a: App): Child {
  const w = a.w!, n = w.nation, d = w.countries[w.focus].demo, S = n.series, ser: Ser[] = [{ name: 'Népesség', color: CAT[0], v: S.v.pop ?? [] }];
  return [h('div', { class: 'stats' }, stat('Népesség', `${num(d.pop, 2)} M`), stat('Termékenység', num(d.tfr, 2), 'gyermek egy nőre'), stat('Várható élettartam', `${num(d.life, 1)} év`)),
    sec('Korösszetétel', row('Fiatalok', d.y, pct(d.y, 0)), row('Dolgozó korúak', d.w, pct(d.w, 0)), row('Idősek', d.o, pct(d.o, 0))), sec('Mozgás', kv('Vándorlási egyenleg', `${num(d.migr * d.pop * 1000, 1)} ezer fő évente`)),
    len(n, 'pop') > 2 ? sec('', figure('Népesség, millió fő', { chart: lineChart({ series: ser, from: S.from, unit: ' M', dg: 2, h: 160 }), table: seriesTable(ser, S.from, 1, ' M'), open: a.v('t.pop', false), toggle: () => a.set('t.pop', !a.v('t.pop', false)) })) : null,
    note('A kiinduló népesedési adatok forrása a Világbank és a KSH; a folytatás szimuláció.')];
}
export function society(a: App): Page {
  const w = a.w!, tab = a.v<string>('tab.society', 'mood'); return { title: 'Társadalom', sub: `${ROW.get(w.focus)?.hu ?? w.focus}: közérzet, választói csoportok, népesedés`, tabs: tabs([['mood', 'Közérzet'], ['grp', 'Csoportok'], ['dem', 'Népesedés']], tab, (x) => a.set('tab.society', x)), body: tab === 'grp' ? groups(a) : tab === 'dem' ? demography(a) : mood(a) };
}
