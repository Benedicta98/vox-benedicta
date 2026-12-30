/** A keret: kezdőképernyő, felső sáv (dátum, idő, mutatók), oldalmenü, képernyő, részletlap. */
import { box, btn, DOC, dt, field, h, icon, iconBtn, note, pts, sec, seg, select, tag, toggle, zib, type Child, type V } from './kit.ts';
import { depts, overview, students, teachers } from './s-inst.ts';
import { arts, cur, fin, infra, senate } from './s-work.ts';
import { archive, intl, map } from './s-world.ts';
import { career, ROLE_NOTE, saves, settings, sheet } from './s-more.ts';
import { sandbox } from './s-sandbox.ts';
import { describeRec, factOf, INTL, LFZE, leaderIn, OPEN_MAX, REAL_INSTS, staleLeaderIn } from '../data/db.ts';
import { researchOf } from '../data/research.ts';
import { countryName } from '../sim/context.ts';
import { acadYear, headcount, liveInsts } from '../sim/core.ts';
import { MAJOR_HU, MAJORS, type Major } from '../sim/dims.ts';
import { expenseOf, incomeOf } from '../sim/finance.ts';
import { fmtM } from '../sim/gov.ts';
import { START_YEARS } from '../sim/newgame.ts';
import { ROLE_HU, type Role } from '../sim/player.ts';
import { fmtDate, num } from '../engine/index.ts';
import type { App, Screen } from './app.ts';

const NAV: [string, [Screen, string, string, boolean?][]][] = [
  ['Intézmény', [['overview', 'Intézményi áttekintés', 'gov', true], ['depts', 'Tanszékek', 'town'], ['teachers', 'Oktatók', 'people', true], ['students', 'Hallgatók', 'society']]],
  ['Működés', [['senate', 'Szenátus', 'house', true], ['cur', 'Tantervek', 'desk'], ['arts', 'Művészeti élet', 'sound'], ['fin', 'Pénzügyek', 'eco'], ['infra', 'Infrastruktúra', 'box']]],
  ['Világ', [['intl', 'Nemzetközi kapcsolatok', 'globe'], ['map', 'Pedagógiai térkép', 'ideo', true], ['archive', 'Történelmi archívum', 'archive']]],
  ['Játék', [['career', 'Pályám', 'career'], ['sandbox', 'Homokozó', 'branch'], ['saves', 'Mentések', 'save'], ['settings', 'Beállítások', 'gear']]],
];
const SHORT: Partial<Record<Screen, string>> = { overview: 'Áttekintés', teachers: 'Oktatók', senate: 'Szenátus', map: 'Térkép' };
const SCREENS: Record<Screen, (a: App) => Child> = { overview, depts, teachers, students, senate, cur, arts, fin, infra, intl, map, archive, career, sandbox, saves, settings };

function start(a: App): Child {
  const y = a.get<number>('st-y', 2026), linked = a.get<boolean>('st-link', false) && !!a.link, sc = a.get<string>('st-sc', a.link?.scenarios[0]?.id ?? ''), yy = linked ? +(a.link!.scenarios.find((s) => s.id === sc)?.start.slice(0, 4) ?? 2026) - (+(a.link!.scenarios.find((s) => s.id === sc)?.start.slice(5, 7) ?? 1) >= 9 ? 0 : 1) : y;
  const L = REAL_INSTS.filter((r) => r.founded <= yy), fo0 = a.get<string>('st-f', 'lfze'), fo = L.some((r) => r.id === fo0) ? fo0 : L[0]?.id ?? 'lfze', role = a.get<Role>('st-r', 'observer'), sb = a.get<boolean>('st-sb', false), name = a.get<string>('st-n', ''), sex = a.get<0 | 1>('st-x', 1), major = a.get<Major>('st-m', 'piano'), seed = a.get<string>('st-s', 'zeneakademia');
  const R = L.find((r) => r.id === fo), rs = R ? researchOf(R.id) : undefined, lead = R ? leaderIn(R, yy) : null, stale = R ? staleLeaderIn(R, yy) : null;
  return h('div', { class: 'zst' }, h('h1', null, h('i', { class: 'zmark' }), 'Zeneakadémia Manager'), h('p', { class: 'lead' }, 'Önálló életet élő zenei felsőoktatási világ: oktatók, hallgatók, szenátusok és rektorok, akik maguk hozzák a döntéseiket. Csatlakozhatsz hallgatóként, oktatóként vagy vezetőként, de megfigyelőként is végignézheted, merre tart a világ.'),
    a.busy ? box('sim', a.busy, h('div', { class: 'prog' }, h('i', { style: 'width:60%' }))) : null,
    a.link ? sec('Világ', seg([[0, 'Önálló világ'], [1, 'Összekapcsolva a politikai szimulációval']], linked ? 1 : 0, (v) => a.set('st-link', !!v), 'Világ'), linked ? [h('div', { class: 'fr', style: 'margin-top:10px' }, select(sc, a.link.scenarios.map((s) => [s.id, s.label] as [string, string]), (v) => a.set('st-sc', v), 'A politikai szimuláció kezdőpontja')), note('A kormányváltások, a költségvetés, az infláció, a felsőoktatási autonómia és a demográfia a Global Political Simulator 2.0 világából érkezik; a zenei intézmények összesítve visszahatnak az országokra. A politikai világ megfigyelő módban, magától él.')] : note('Az országok környezetét a játék saját, egyszerű modellje adja.')) : null,
    linked ? null : sec('Kezdőév', h('div', { class: 'chips' }, START_YEARS.map((s) => h('button', { key: s.y, type: 'button', class: s.y === y ? 'on' : '', onclick: () => a.set('st-y', s.y) }, h('b', null, String(s.y)), h('small', null, s.note))))),
    sec('Kiemelt intézmény', h('div', { class: 'fr' }, select(fo, L.map((r) => [r.id, `${r.n} (${r.city}, ${r.founded})`] as [string, string]), (v) => a.set('st-f', v), 'Intézmény')),
      R ? note(lead && factOf(lead.r) ? `Vezetője ${yy}-ben a források szerint: ${lead.p.n} (${String(lead.r[1])}; ${describeRec(lead.r)[2]}).${rs ? ` Az intézményről ${rs.stat.facts} forrásolt adat áll rendelkezésre ${rs.sources.length} forrásból.` : ''}` : lead ? `Vezetője ${yy}-ben a nyilvános adatbázis szerint: ${lead.p.n} (${String(lead.r[1])}${lead.r[3] ? '' : ', záró dátum nélküli adat: a lekérdezéskori állapotot tükrözi'}).` : stale ? `Az adatbázis utolsó vezetői adata: ${stale.p.n} (${String(stale.r[1])}, ${String(stale.r[2]).slice(0, 4)}-tól, záró dátum nélkül). ${OPEN_MAX} évnél régebbi lezáratlan adatot a játék nem tekint a kezdőnapon érvényes ténynek, ezért ${yy}-ben generált szereplő áll majd az intézmény élén.` : `Az adatbázis ${yy}-re nem ismer vezetőt ehhez az intézményhez: generált szereplő áll majd az élén.`, ' A szimuláció ezt az intézményt követi teljes részletességgel; a többi ', String(L.length - 1), ' párhuzamosan, mintával működik.') : null),
    sec('Szerep', h('div', { class: 'rolegrid' }, (Object.keys(ROLE_HU) as Role[]).map((r) => h('button', { key: r, type: 'button', class: r === role ? 'on' : '', onclick: () => a.set('st-r', r) }, h('b', null, ROLE_HU[r]), h('small', null, ROLE_NOTE[r])))),
      role !== 'observer' ? h('div', { class: 'fr', style: 'margin-top:12px' }, field('A karaktered neve', name, (v) => a.set('st-n', v), { max: 40, ph: 'ha üres, a játék ad nevet' }), h('label', { class: 'field' }, h('span', null, 'Szak'), select(major, MAJORS.map((x) => [x, MAJOR_HU[x]] as [string, string]), (v) => a.set('st-m', v), 'Szak')), h('label', { class: 'field' }, h('span', null, 'Megszólítás'), seg([[1, 'nő'], [0, 'férfi']], sex, (v) => a.set('st-x', v)))) : null,
      role !== 'observer' && role !== 'student' && role !== 'teacher' ? note('Vezetőként a hivatalban lévő helyére lépsz: ez a játék kezdőfeltétele, nem dokumentált tény.') : null,
      note('A szerep később is váltható: a megfigyelő mód játék közben bármikor be- és kikapcsolható, megfigyelőként pedig bármikor be lehet lépni a játékba.')),
    sec('Játékmód', seg([[0, 'Szabályos játék'], [1, 'Homokozó']], sb ? 1 : 0, (v) => a.set('st-sb', !!v), 'Játékmód'),
      note(sb ? 'Homokozóban a szabályok megkerülhetők: a javaslatok szavazás nélkül életbe léptethetők, vezetők nevezhetők ki, oktatók hívhatók át, események indíthatók, és átírhatók az intézmények mutatói, pénzügyei és az országok környezete. Minden beavatkozás „Homokozó:” jelzéssel kerül a krónikába. A kapott eredmény szimuláció: nem valós adat és nem előrejelzés.' : 'A változásokhoz a szabályos út vezet: javaslat, szavazás, választás. Futó játékból később is nyitható homokozó-ág, az eredeti játék megtartásával.')),
    sec('A világ magja', h('div', { class: 'fr' }, field('Mag', seed, (v) => a.set('st-s', v), { max: 40 })), note('Azonos magból és azonos döntésekből mindig ugyanaz a világ lesz.')),
    h('div', { class: 'acts', style: 'margin-top:22px' }, btn('Indítás', () => a.begin({ seed, year: y, focus: fo, role, name, sex, major, linked, scenario: sc, sandbox: sb }), { kind: 'pri', off: !!a.busy, ico: 'play' }), iconBtn(a.dark ? 'sun' : 'moon', 'Sötét vagy világos megjelenés', () => a.setTheme(a.dark ? 'light' : 'dark'))),
    a.saves.length ? sec('Folytatás', a.saves.slice(0, 6).map((s) => h('button', { key: s.id, type: 'button', class: 'li', onclick: () => void a.load(s.id) }, h('span', { class: 'm' }, h('b', null, s.name, s.auto ? tag('automatikus') : null, s.linked ? tag('közös világ') : null, s.sandbox ? tag('homokozó') : null), h('small', null, `${s.inst} · ${s.who}`)), h('span', { class: 'e' }, dt(s.day))))) : null,
    sec('Betöltés fájlból', h('label', { class: 'btn ghost' }, 'Mentés kiválasztása', h('input', { type: 'file', accept: '.zmsave,.txt', style: 'display:none', onchange: (e: Event) => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) void f.text().then((t) => a.importText(t)); } }))),
    sec('Mi valós és mi szimulált?', box('doc', 'Dokumentált adatok', h('p', null, `${num((LFZE.counts?.people ?? 0) + (INTL.counts?.people ?? 0))} valós személy (közülük ${num(LFZE.counts?.people ?? 0)} a Liszt Ferenc Zeneművészeti Egyetemhez kötve) és ${REAL_INSTS.length} intézmény nyilvános forrásból: Wikidata, lekérdezve ${LFZE.retrieved}. A személyi lapokon a dokumentált pálya külön, forrásmegjelöléssel szerepel.`)),
      box('sim', 'Szimulált tartalom', h('p', null, 'A kezdőnap utáni minden esemény, a generált szereplők, a képesség- és jellemértékek, a pedagógiai profilok és a pénzügyek a szimuláció részei: nem valós adatok és nem előrejelzések. Valós személyhez a játék nem rendel jellemvonást, konfliktust vagy saját pedagógiai álláspontot; ma tanuló hallgatók adatait nem tartalmazza.'))));
}
const nv = (a: App, s: Screen, label: string, ico: string, mb: boolean, n = 0): V => h('button', { key: s, type: 'button', class: `nv${a.screen === s ? ' on' : ''}${mb ? ' mb' : ''}`, onclick: () => a.go(s), title: label, 'aria-current': a.screen === s ? 'page' : undefined }, icon(ico), h('span', null, mb ? SHORT[s] ?? label : label), n ? h('i', { class: 'n' }, String(n)) : null);
export function shell(a: App): Child {
  const m = a.m; if (!m) return [start(a), toast(a)];
  const i = a.i, p = a.me, pl = p ? m.player : null, obs = m.mode === 'observer', wait = pl ? pl.inbox.length + (p?.inst && m.insts[p.inst] ? m.insts[p.inst].proposals.filter((x) => x.state === 'open' && x.mine && x.roll?.[p.id] === undefined).length : 0) : 0, b = i.fin.last, ay = acadYear(m), rank = m.rank.findIndex((x) => x[0] === i.id) + 1, run = a.speed > 0 || a.jump > 0;
  const groups = (mobile: boolean): V[] => NAV.map(([g, l]) => h('div', { class: 'ng', key: g }, h('h6', null, g), l.map(([s, label, ico, mb]) => nv(a, s, s === 'career' && !pl ? 'Megfigyelő mód' : label, ico, !mobile && !!mb, s === 'career' ? wait : 0))));
  const top = a.sheets[a.sheets.length - 1], sh = top ? sheet(a, top) : null;
  return [
    h('header', { id: 'ztop' }, h('button', { type: 'button', class: 'brand', onclick: () => a.go('overview'), 'aria-label': 'Zeneakadémia Manager' }, h('i', { class: 'zmark' }), h('span', null, h('b', null, 'Zeneakadémia'), h('small', null, 'Manager'))),
      h('div', { class: 'date' }, h('b', null, h('span', { class: 'full' }, fmtDate(m.day)), h('span', { class: 'brief' }, fmtDate(m.day, 'hu', true))), h('small', null, a.jump ? `előreléptetés… ${Math.round((1 - a.jump / Math.max(1, a.jumpAll)) * 100)}%` : `${ay}/${String((ay + 1) % 100).padStart(2, '0')}. tanév${a.L ? ' · közös világ' : ''}${obs ? ' · megfigyelő' : ''}${m.sandbox ? ' · homokozó' : ''}`)),
      h('div', { class: 'time' }, iconBtn(run ? 'pause' : 'play', run ? 'Megállítás' : 'Indítás', () => (run ? a.setSpeed(0) : a.setSpeed(1)), run), [1, 2, 3].map((s) => h('button', { key: s, type: 'button', class: `spd${a.speed === s ? ' on' : ''}${s < 3 ? ' sx' : ''}`, onclick: () => a.setSpeed(s), title: ['lassú', 'közepes', 'gyors'][s - 1] }, `${s}×`)),
        h('button', { type: 'button', class: 'spd jmp', onclick: () => a.skip(30), title: 'Egy hónap előre' }, '+1 hó'), h('button', { type: 'button', class: 'spd', onclick: () => a.skip(365), title: 'Egy év előre' }, '+1 év')),
      h('div', { class: 'zsel' }, select(i.id, liveInsts(m).map((o) => [o.id, o.short + (o.id === m.focus ? ' ★' : '')] as [string, string]), (v) => a.watch(v), 'Megtekintett intézmény')),
      h('div', { class: 'kpis' }, pl ? h('button', { type: 'button', class: 'kpi', onclick: () => a.go('career') }, h('span', null, 'Döntésre vár'), h('b', null, String(wait), wait ? h('i', { class: 'n' }, '!') : null)) : null, h('button', { type: 'button', class: 'kpi', onclick: () => a.go('students') }, h('span', null, 'Hallgatók'), h('b', null, num(headcount(i)))), h('button', { type: 'button', class: 'kpi', onclick: () => a.go('intl') }, h('span', null, 'Presztízs'), h('b', null, pts(i.prestige), rank ? h('small', null, `${rank}.`) : null)),
        h('button', { type: 'button', class: 'kpi x', onclick: () => a.go('fin') }, h('span', null, 'Tavalyi egyenleg'), h('b', null, b ? fmtM(incomeOf(b) - expenseOf(b), i) : '–'))),
      h('div', { class: 'topr' }, zib('eye', obs ? (a.char ? 'Megfigyelő mód kikapcsolása: vissza a karakteremhez' : 'Megfigyelő mód: belépés a játékba') : 'Megfigyelő mód bekapcsolása: a karakteremet a gép viszi', () => a.observe(!obs), obs), iconBtn(a.dark ? 'sun' : 'moon', 'Sötét vagy világos megjelenés', () => a.setTheme(a.dark ? 'light' : 'dark')), iconBtn('save', 'Mentés', () => void a.save(false)))),
    h('nav', { id: 'znav', 'aria-label': 'Képernyők' }, groups(false), h('button', { type: 'button', class: `nv zmore${a.menu ? ' on' : ''}`, onclick: () => { a.menu = !a.menu; a.draw(); } }, icon('more'), h('span', null, 'Több'), wait ? h('i', { class: 'n' }, String(wait)) : null)),
    h('main', { id: 'zmain' }, a.direct && a.screen !== 'sandbox' ? h('div', { class: 'zban', key: 'zban' }, h('span', null, h('b', null, 'Homokozó – közvetlen szerkesztés. '), 'A javaslatok szavazás nélkül, azonnal életbe lépnek.'), btn('Kikapcsolom', () => a.setDirect(false), { small: true, kind: 'ghost' })) : null, SCREENS[a.screen](a)),
    a.menu ? h('div', { class: 'zmenu' }, h('div', { class: 'acts', style: 'justify-content:space-between;padding:4px 10px 10px' }, h('b', null, i.name), iconBtn('x', 'Bezárás', () => { a.menu = false; a.draw(); })), h('div', { style: 'padding:0 10px 10px' }, select(i.id, liveInsts(m).map((o) => [o.id, `${o.short} (${o.city}, ${countryName(o.iso)})`] as [string, string]), (v) => a.watch(v), 'Megtekintett intézmény')), groups(true)) : null,
    sh ? h('aside', { id: 'zsheet', 'aria-label': sh[0] }, h('div', { class: 'handle' }, h('span', null, sh[0]), h('div', null, a.sheets.length > 1 ? iconBtn('left', 'Vissza', () => a.back()) : null, iconBtn('x', 'Bezárás', () => a.close()))), h('div', { class: 'pb', key: top!.k + top!.id }, sh[1])) : null,
    toast(a),
  ];
}
const toast = (a: App): Child => (a.toast ? h('div', { class: `ztoast${a.toast.bad ? ' bad' : ''}`, role: 'status' }, a.toast.text) : null);
export { DOC, toggle };
