/** Képernyők: szenátus, tantervek, művészeti élet, pénzügyek, infrastruktúra. */
import { CROSS_HU, eraShare } from '../sim/adims.ts';
import { progOf } from '../sim/arts.ts';
import { bars, box, btn, CAT, dt, empty, ev, field, grid, h, head, hemicycle, kv, meter, note, pc, pts, row, sec, seg, select, slider, stat, tabs, tag, tbl, yr, DOC, type Child, type V } from './kit.ts';
import { ser, who, yfig } from './view.ts';
import { teachersOf, yearOf } from '../sim/core.ts';
import { AREA_HU, AREAS, capFirst, headForm, headOf, MAJOR_HU, STYLE_HU, STYLES } from '../sim/dims.ts';
import { ALLOC, BUDGET_HU, EXPENSE, expenseOf, forecast, INCOME, incomeOf, projectNeed, PROJECTS } from '../sim/finance.ts';
import { fmtM, senators } from '../sim/gov.ts';
import { available, MDIMS } from '../sim/methods.ts';
import { PDIM } from '../sim/dims.ts';
import { num } from '../engine/index.ts';
import type { App } from './app.ts';
import type { Budget, Inst, Project, Proposal } from '../sim/types.ts';

const LEVEL: Record<string, string> = { senate: 'szenátusi szavazás', rector: 'rektori hatáskör', dept: 'tanszéki értekezlet' };
const STATE: Record<string, string> = { open: 'napirenden', passed: 'elfogadva', failed: 'elutasítva', withdrawn: 'visszavonva' };
const OFF: Record<string, string> = { rector: 'Rektorválasztás', head: 'Tanszékvezető-választás', dean: 'Dékánválasztás' };
/** Egy javaslat kártyája: cím, előterjesztő, indoklás; ha a játékos szavazata kell, szavazógombok. */
export function propCard(a: App, pr: Proposal): V {
  const m = a.m!, p = a.me, can = pr.state === 'open' && !!p && pr.mine && pr.roll?.[p.id] === undefined, mine = p ? pr.roll?.[p.id] : undefined;
  return h('div', { class: `card${can ? ' hot' : ''}`, key: pr.id }, h('h4', null, pr.title), h('p', null, pr.why), h('small', null, `Előterjesztő: ${m.people[pr.by ?? '']?.name ?? 'az intézmény vezetése'} · ${LEVEL[pr.level]} · `, pr.state === 'open' ? `döntés: ${dt(pr.due)}` : STATE[pr.state] + (pr.forced ? ' (homokozó-beavatkozás, szavazás nélkül)' : ''), pr.votes ? ` · ${pr.votes[0]} igen, ${pr.votes[1]} nem, ${pr.votes[2]} tartózkodás${pr.votes[3] ? `, ${pr.votes[3]} nem szavazott (nincs ismert álláspontja)` : ''}` : ''),
    h('div', { class: 'acts' }, can ? [btn('Igen', () => a.cmd({ k: 'vote', id: pr.id, v: 1 }), { kind: 'pri', small: true }), btn('Nem', () => a.cmd({ k: 'vote', id: pr.id, v: -1 }), { small: true }), btn('Tartózkodom', () => a.cmd({ k: 'vote', id: pr.id, v: 0 }), { small: true, kind: 'ghost' })] : mine !== undefined ? h('small', null, `A szavazatod: ${mine > 0 ? 'igen' : mine < 0 ? 'nem' : 'tartózkodás'}`) : null, m.sandbox && pr.state === 'open' ? [btn('Életbe léptetem', () => a.cmd({ k: 'sandbox', op: 'vote', inst: pr.inst, id: pr.id, pass: true }), { small: true, kind: 'ghost', hint: 'Homokozó: szavazás nélkül életbe lép' }), btn('Leveszem a napirendről', () => a.cmd({ k: 'sandbox', op: 'vote', inst: pr.inst, id: pr.id, pass: false }), { small: true, kind: 'ghost', hint: 'Homokozó: szavazás nélkül lekerül a napirendről' })] : null, btn('Részletek', () => a.open('prop', pr.id), { small: true, kind: 'quiet' })));
}
export function senate(a: App): Child {
  const m = a.m!, i = a.i, S = senators(m, i), grp = (p: (typeof S)[number]): number => (p.kind === 'student' ? 2 : p.t?.office ? 0 : 1), O = S.slice().sort((x, y) => grp(x) - grp(y)), n = [0, 1, 2].map((g) => S.filter((p) => grp(p) === g).length);
  const open = i.proposals.filter((p) => p.state === 'open'), done = i.proposals.filter((p) => p.state !== 'open').slice(-14).reverse(), el = i.elections.slice(-6).reverse(), tm = a.get<number>('sn-term', i.pol.term), mx = a.get<number>('sn-max', i.pol.maxTerms);
  return [head('Szenátus', `${S.length} tag · megbízatásuk ${yr(i.senateUntil)}-ig szól`),
    h('div', { class: 'pb', key: 'senate' }, grid(
      sec('Összetétel', S.length ? hemicycle([['Vezetők', CAT[0], n[0]], ['Választott oktatók', CAT[1], n[1]], ['Hallgatói képviselők', CAT[2], n[2]]], Math.floor(S.length / 2) + 1, { names: (k) => O[k]?.name ?? '' }) : empty('A szenátus még nem alakult meg.'),
        h('div', { class: 'leg' }, [['Vezetők', n[0]], ['Választott oktatók', n[1]], ['Hallgatói képviselők', n[2]]].map(([l, c], k) => h('span', { key: k }, h('i', { class: 'dot', style: `background:${CAT[k]}` }), `${l}: ${c}`))),
        kv(capFirst(headOf(i)), who(a, i.rector, { tag: true }), `${yr(i.rectorSince)} óta, ${i.rectorTerms}. ciklus`), kv(`Következő ${headOf(i)}választás`, dt(i.nextRector)), kv(`${capFirst(headForm(i, 'adj'))} megbízás`, `${i.pol.term} év`, `legfeljebb ${i.pol.maxTerms} ciklus`)),
      sec(['Napirenden', open.length ? h('i', { class: 'n' }, String(open.length)) : null], open.length ? open.map((p) => propCard(a, p)) : empty('Nincs nyitott javaslat.'),
        a.member ? box('sim', 'Javaslat a rektori megbízás rendjéről', slider('A megbízás hossza', tm, 2, 8, 1, (v) => a.set('sn-term', v), (v) => `${v} év`), slider('Ciklusok száma legfeljebb', mx, 1, 5, 1, (v) => a.set('sn-max', v), (v) => String(v)), btn('Benyújtom', () => a.propose('term', { term: tm, maxTerms: mx }), { off: tm === i.pol.term && mx === i.pol.maxTerms })) : null,
        note('Tantervi, felvételi, módszertani és szervezeti javaslatot a megfelelő képernyőn lehet benyújtani; szavazati joga a szenátus tagjainak van.')),
      sec('Választások', el.length ? el.map((e, k) => h('div', { class: 'card', key: k }, h('h4', null, `${OFF[e.office] ?? e.office}${e.of ? ` – ${e.of}` : ''}, ${dt(e.day)}`), e.cands.map((c) => kv([who(a, c.id), c.id === e.winner ? tag('megválasztva', 'sim') : null], c.votes.join(' → '), c.prog)), e.override ? h('p', { class: 'note' }, 'A fenntartó felülbírálta a testület döntését.') : null, e.note ? h('p', { class: 'note' }, e.note) : null)) : empty('A játék kezdete óta még nem volt választás.'),
        note('A választások a szimuláció eseményei. A szavazatok fordulónként láthatók.')),
      sec('Lezárt javaslatok', done.length ? done.map((p) => h('button', { key: p.id, type: 'button', class: 'li', onclick: () => a.open('prop', p.id) }, h('span', { class: 'm' }, h('b', null, p.title), h('small', null, `${dt(p.due)} · ${LEVEL[p.level]}`)), h('span', { class: 'e' }, h('b', null, STATE[p.state]), p.votes ? `${p.votes[0]}–${p.votes[1]}` : p.forced ? 'homokozó' : ''))) : empty('Még nem született döntés.')))),
  ];
}

const step = (a: App, label: string, val: string, kind: string, lo: Record<string, unknown>, hi: Record<string, unknown>, sub?: string): V => kv(label, [val, a.member ? [' ', btn('−', () => a.propose(kind, lo), { small: true, kind: 'ghost', hint: 'Javaslat a csökkentésre' }), ' ', btn('+', () => a.propose(kind, hi), { small: true, kind: 'ghost', hint: 'Javaslat a növelésre' })] : null], sub);
export function cur(a: App): Child {
  const m = a.m!, i = a.i, P = i.pol, tab = a.get<'cur' | 'adm' | 'met'>('c-tab', 'cur'), T = teachersOf(m, i), from = a.get<number>('c-from', 0), to = a.get<number>('c-to', 5), v = a.get<number>('c-v', 0.02), y = yearOf(m);
  const M = Object.values(m.methods).filter((x) => available(m, x, y)), share = (id: string): number => (T.length ? T.filter((t) => t.t!.method === id).length / T.length : 0), areaOpts = AREAS.map((k, x) => [String(x), AREA_HU[k]] as [string, string]);
  const nm = a.get('mn-name', ''), np = a.get<number[]>('mn-pos', [0.5, 0.6, 0.55, 0.55, 0.6, 0.45]), nd = a.get('mn-desc', ''), p = a.me;
  return [head('Tantervek', 'tanterv, felvételi, vizsgarend és tanítási módszerek', tabs([['cur', 'Tanterv'], ['adm', 'Felvételi és vizsgák'], ['met', 'Módszerek', M.length]], tab, (x) => a.set('c-tab', x))),
    h('div', { class: 'pb', key: 'cur-' + tab }, tab === 'cur' ? grid(
      sec('Kreditarányok', bars(AREAS.map((k, x) => ({ name: AREA_HU[k], color: CAT[x % CAT.length], v: P.cur[x], val: pc(P.cur[x]) })), Math.max(...P.cur)), note('A kreditarány azt mutatja, a képzési idő mekkora része jut az egyes területekre. Az arányok közvetlenül hatnak a hallgatók képességeinek fejlődésére.')),
      sec('Az oktatás rendje', step(a, 'Heti egyéni óra', `${P.lesson} perc`, 'lesson', { v: P.lesson - 5 }, { v: P.lesson + 5 }, 'a főtárgy órája hallgatónként'), step(a, 'Mesterkurzusok', `${P.mc} évente`, 'mc', { v: P.mc - 1 }, { v: P.mc + 1 }, 'vendégművészek kurzusai'), step(a, 'Külföldi részképzés', pc(P.exch), 'exch', { v: P.exch - 0.02 }, { v: P.exch + 0.02 }, 'a hallgatók ekkora része mehet évente'),
        kv('Kötelező és választható tárgyak', pc(1 - P.cur[8]), `szabadon választható: ${pc(P.cur[8])}`)),
      a.member ? sec('Tantervmódosítás', box('sim', 'Javaslat a szenátusnak', h('div', { class: 'fr' }, select(String(to), areaOpts, (x) => a.set('c-to', +x), 'Több'), select(String(from), areaOpts, (x) => a.set('c-from', +x), 'Kevesebb')), seg([[0.01, '1 százalékpont'], [0.02, '2'], [0.04, '4']], v, (x) => a.set('c-v', x), 'Mérték'),
        h('p', { class: 'note' }, `Több: ${AREA_HU[AREAS[to]].toLowerCase()}; kevesebb: ${AREA_HU[AREAS[from]].toLowerCase()}.`), h('div', { class: 'acts' }, btn('Benyújtom', () => a.propose('cur', { from, to, v }), { kind: 'pri', off: from === to })))) : null,
      sec('A reformok nyoma', yfig(a, 'c-ref', 'Elfogadott reformok évente', ser(i, 'year'), [{ name: 'Elfogadott javaslatok', v: ser(i, 'reforms') }], { zero: true }))) : tab === 'adm' ? grid(
      sec('Felvételi követelmények', step(a, 'Ponthatár', pts(P.adm.thr), 'adm', { thr: P.adm.thr - 0.03 }, { thr: P.adm.thr + 0.03 }, 'a felvételi meghallgatás minimuma'), step(a, 'Felvehető létszám', `${P.adm.seats} fő`, 'adm', { seats: Math.round(P.adm.seats * 0.92) }, { seats: Math.round(P.adm.seats * 1.08) + 1 }, 'évente'),
        step(a, 'Külföldi hallgatók megcélzott aránya', pc(P.adm.intl), 'adm', { intl: P.adm.intl - 0.03 }, { intl: P.adm.intl + 0.03 }), step(a, 'Költségtérítéses helyek', pc(P.adm.fee), 'adm', { fee: P.adm.fee - 0.05 }, { fee: P.adm.fee + 0.05 }),
        h('p', { class: 'note' }, 'A felvételi részek súlya:'), ['Technika', 'Zeneiség', 'Elmélet', 'Kreativitás'].map((l, k) => row(l, P.adm.w[k], pc(P.adm.w[k]), CAT[k])),
        a.member ? h('div', { class: 'acts' }, btn('Nagyobb súly a kreativitásnak', () => a.propose('adm', { w: P.adm.w.map((x, k) => (k === 3 ? x + 0.08 : x)) }), { small: true, kind: 'ghost' }), btn('Nagyobb súly a technikának', () => a.propose('adm', { w: P.adm.w.map((x, k) => (k === 0 ? x + 0.08 : x)) }), { small: true, kind: 'ghost' }), btn('Nagyobb súly az elméletnek', () => a.propose('adm', { w: P.adm.w.map((x, k) => (k === 2 ? x + 0.08 : x)) }), { small: true, kind: 'ghost' })) : null),
      sec('Vizsgarend és diplomakoncert', step(a, 'A vizsgák szigora', pts(P.exam.strict), 'exam', { strict: P.exam.strict - 0.05 }, { strict: P.exam.strict + 0.05 }), step(a, 'Külső zsűritagok aránya', pc(P.exam.jury), 'exam', { jury: P.exam.jury - 0.1 }, { jury: P.exam.jury + 0.1 }),
        ['Kamaramű', 'Saját mű vagy rögtönzés', 'Tanítási bemutató'].map((l, k) => kv(`Diplomakoncert: ${l.toLowerCase()}`, [P.exam.dipl[k] ? 'kötelező' : 'nem kötelező', a.member ? [' ', btn(P.exam.dipl[k] ? 'Eltörlés' : 'Bevezetés', () => a.propose('exam', { dipl: P.exam.dipl.map((x, j) => (j === k ? !x : x)) }), { small: true, kind: 'ghost' })] : null])),
        i.adm ? note(`A legutóbbi felvételin ${num(i.adm.app)} jelentkezőből ${num(i.adm.in)} főt vettek fel.`) : null)) : [
      grid(M.map((x) => h('section', { class: 'sec', key: x.id }, h('h3', null, x.name, P.methods[x.id] === 2 ? tag('bevezetve', 'sim') : P.methods[x.id] === 1 ? tag('kísérlet', 'sim') : null), h('p', null, x.desc), kv('Az oktatók közül ezzel tanít', pc(share(x.id)), meter(share(x.id))), kv('Eredete', x.built ? (x.since ? `${x.since} óta terjed` : 'a kezdetektől') : [who(a, x.by), ` (${x.since})`]),
        h('div', { class: 'acts' }, btn('Részletek', () => a.open('method', x.id), { small: true, kind: 'ghost' }), a.member ? [(P.methods[x.id] ?? 0) < 1 ? btn('Kísérleti program', () => a.propose('method', { id: x.id, level: 1 }), { small: true }) : null, (P.methods[x.id] ?? 0) < 2 ? btn('Intézményi bevezetés', () => a.propose('method', { id: x.id, level: 2 }), { small: true }) : null, (P.methods[x.id] ?? 0) > 0 ? btn('Támogatás megszüntetése', () => a.propose('method', { id: x.id, level: 0 }), { small: true, kind: 'quiet' }) : null] : null)))),
      p?.kind === 'teacher' ? sec('Saját módszer kidolgozása', box('sim', 'Új tanítási módszer', field('A módszer neve', nm, (x) => a.set('mn-name', x), { max: 60 }), MDIMS.map((d, k) => slider(PDIM[d].name, np[k], 0.05, 0.95, 0.05, (x) => a.set('mn-pos', np.map((q, j) => (j === k ? x : q))), (x) => pts(x), { sub: `${PDIM[d].lo} ↔ ${PDIM[d].hi}` })), field('Rövid leírás', nd, (x) => a.set('mn-desc', x), { max: 200 }),
        h('div', { class: 'acts' }, btn('Kidolgozom', () => { if (a.cmd({ k: 'method.new', name: nm, pos: np, desc: nd }).ok) a.set('mn-name', ''); }, { kind: 'pri', off: nm.trim().length < 3 })), note('A módszer hatása a hat jellemzőből számolódik: amit az egyik területen nyer, azt másutt időben és terhelésben megfizeti. Az igényesebb módszerhez több pedagógiai felkészültség kell.'))) : null,
      note('A módszerek hatása a hallgatók fejlődésére valódi: a tanár felkészültségétől, a módszerrel töltött évektől és a tantervtől is függ. A beépített módszerek leírása általános szakmai irányokat jelöl, nem egyes valós személyek nézeteit.'),
    ]),
  ];
}

export function arts(a: App): Child {
  const m = a.m!, i = a.i, E = m.ensembles.filter((e) => e.inst === i.id && !e.ended).sort((x, y) => y.fame - x.fame), W = m.works.filter((w) => w.inst === i.id).slice(-14).reverse(), log = m.chron.filter((x) => x.inst === i.id && x.kind === 'art').slice(-10).reverse(), Y = ser(i, 'year');
  const PR = progOf(m, i), R = i.pol.rep ?? { pop: 0, film: 0, cross: 0 };
  const T = [...teachersOf(m, i), ...i.students.map((id) => m.people[id]).filter(Boolean)], taste = STYLES.map((_, k) => (T.length ? T.reduce((s, p) => s + (p.taste[k] ?? 0), 0) / T.length : 0));
  return [head('Művészeti élet', 'hangversenyek, új művek, együttesek, repertoár'),
    h('div', { class: 'pb', key: 'arts' }, grid(
      h('section', { class: 'sec zfull' }, h('div', { class: 'stats' }, stat('Hangversenyek idén', num(i.acc.concerts ?? 0)), stat('Új művek idén', num(i.acc.works ?? 0)), stat('Működő együttesek', String(E.length)), stat('Mesterkurzusok', `${i.pol.mc} évente`), stat('Hangversenytermek', String(i.infra.halls.length), `${num(i.infra.halls.reduce((s, x) => s + x.seats, 0))} ülőhely`))),
      sec('Repertoár: az intézmény és a világ', STYLES.map((s, k) => row(STYLE_HU[s], taste[k] / Math.max(...taste, ...m.trend), pc(taste[k]), CAT[k % CAT.length], m.trend[k] / Math.max(...taste, ...m.trend))), note('Sáv: az intézmény oktatóinak és hallgatóinak érdeklődése; jelölő: a nemzetközi hangversenyélet irányzata. Az irányzatok évről évre változnak; a közönség az irányzathoz illő műsort keresi.')),
      sec('Műsorszerkezet és műsorpolitika', PR.filter((x) => x.share >= 0.005 || x.pol).map((x, k) => row(x.name, x.share / Math.max(0.01, ...PR.map((z) => z.share)), pc(x.share), x.pol ? CAT[7] : CAT[k % CAT.length])),
        step(a, 'Filmzene a hangverseny- és vizsgaműsorokban', pc(R.film), 'rep', { film: Math.max(0, R.film - 0.02) }, { film: Math.min(0.3, R.film + 0.02) }, `a korszak szakmai közegében elfogadott arány: ${pc(eraShare(yr(m.day), 'film'))}`),
        step(a, 'Populáris művek (pop, rock, elektronikus zene) a műsorokban', pc(R.pop), 'rep', { pop: Math.max(0, R.pop - 0.02) }, { pop: Math.min(0.3, R.pop + 0.02) }, `a korszak szakmai közegében elfogadott arány: ${pc(eraShare(yr(m.day), 'pop'))}`),
        step(a, 'Műfajközi projektek támogatása', CROSS_HU[R.cross], 'rep', { cross: Math.max(0, R.cross - 1) }, { cross: Math.min(2, R.cross + 1) }, `műfajközi estek idén: ${num(i.acc.crossP ?? 0)}`),
        note('A műsorpolitikáról a szenátus dönt; a szavazók a szakmai profiljuk műfaji dimenziói szerint foglalnak állást, és akinek a kérdésben nincs ismert álláspontja, nem szavaz. A nagyobb filmzenei és populáris arány több közönséget hoz; ha meghaladja a korszak szakmai közegében elfogadott arányt, az intézmény szakmai megítélése romlik, és az ellenző oktatók elégedetlenebbek (modellfeltevés).')),
      sec('Együttesek', E.length ? E.slice(0, 12).map((e) => kv(e.name, `${e.members.length} tag`, `${e.kind} · ${yr(e.since)} óta · ${e.concerts} hangverseny · ismertség ${pts(e.fame)}`)) : empty('Jelenleg nincs az intézményhez kötődő együttes.'), note('Az együtteseket a hallgatók és az oktatók maguk alapítják.')),
      sec('Új művek', W.length ? W.map((w) => kv([h('i', null, w.title), w.prem ? tag('bemutatva') : null], who(a, w.by), `${STYLE_HU[STYLES[w.style]]} · ${yr(w.day)} · fogadtatás ${pts(w.q)}`)) : empty('Még nem született új mű.')),
      sec('Évről évre', yfig(a, 'ar-c', 'Hangversenyek és új művek', Y, [{ name: 'Hangversenyek', v: ser(i, 'concerts') }, { name: 'Új művek', v: ser(i, 'works') }], { zero: true })),
      sec('Események', log.length ? log.map((x, k) => h('div', { key: k }, ev(x.day, x.text))) : empty('Még nincs bejegyzés.')))),
  ];
}

const budgetRows = (i: Inst, b: Budget, keys: (keyof Budget)[]): V[] => keys.filter((k) => Math.abs(b[k]) > 1e-9).map((k) => kv(BUDGET_HU[k], fmtM(b[k], i)));
export function fin(a: App): Child {
  const m = a.m!, i = a.i, F = i.fin, b = F.last, P = i.pol, f = forecast(m, i), Y = ser(i, 'year'), al = a.get<number[]>('f-alloc', P.alloc);
  return [head('Pénzügyek', `pénznem: ${i.cur}${i.priv ? ' · magánintézmény, állami normatíva nélkül' : ''}`),
    h('div', { class: 'pb', key: 'fin' }, grid(
      h('section', { class: 'sec zfull' }, h('div', { class: 'stats' }, stat('Készpénz', fmtM(F.cash, i)), stat('Adósság', fmtM(F.debt, i)), stat('Alapítványi vagyon', fmtM(F.endow, i)), stat('Tavalyi bevétel', b ? fmtM(incomeOf(b), i) : '–'), stat('Tavalyi kiadás', b ? fmtM(expenseOf(b), i) : '–'), stat('Idei várható egyenleg', fmtM(f.total[0] - f.total[1], i), 'előrejelzés a mostani szabályokkal')),
        F.austerity ? h('p', { class: 'note' }, h('b', null, 'Megszorítás van érvényben: '), 'a szabad keret csökkentett, új állás és beruházás nem indul, amíg az egyensúly helyre nem áll.') : null),
      sec('Bevételek (legutóbbi lezárt év)', b ? [budgetRows(i, b, INCOME), kv(h('b', null, 'Összesen'), fmtM(incomeOf(b), i))] : empty('Az első költségvetési év augusztus végén zárul.')),
      sec('Kiadások (legutóbbi lezárt év)', b ? [budgetRows(i, b, EXPENSE), kv(h('b', null, 'Összesen'), fmtM(expenseOf(b), i))] : empty('Az első költségvetési év augusztus végén zárul.')),
      sec('Évről évre', yfig(a, 'f-ie', 'Bevétel és kiadás', Y, [{ name: 'Bevétel', v: ser(i, 'income') }, { name: 'Kiadás', v: ser(i, 'expense') }], { unit: ` millió ${i.cur}`, dg: 1, zero: true }), yfig(a, 'f-net', 'Nettó pénzügyi helyzet (készpénz − adósság)', Y, [{ name: 'Nettó helyzet', v: ser(i, 'net') }], { unit: ` millió ${i.cur}`, dg: 1, zero: true })),
      sec('Rektori hatáskör', step(a, 'Oktatói bérszint', pc(P.pay), 'pay', { v: P.pay - 0.04 }, { v: P.pay + 0.04 }, 'az országos oktatói átlaghoz mérve'), step(a, 'Tandíj', fmtM(P.tuition, i), 'tuition', { v: P.tuition * 0.9 }, { v: P.tuition * 1.1 + 1e-4 }, 'költségtérítéses hallgatónak, évente'), step(a, 'Ösztöndíjkeret', pc(P.schol, 1), 'schol', { v: P.schol - 0.01 }, { v: P.schol + 0.01 }, 'a működési alap arányában'),
        note('A bérről, a tandíjról, az ösztöndíjakról és a szabad keret felosztásáról a rektor dönt; javaslatot a rektor és a helyettesei tehetnek.')),
      sec('A szabad keret felosztása', ALLOC.map((k, x) => (a.member ? slider(BUDGET_HU[k], al[x], 0.02, 0.6, 0.02, (q) => a.set('f-alloc', al.map((w, j) => (j === x ? q : w))), (q) => pc(q / al.reduce((s, w) => s + w, 0))) : row(BUDGET_HU[k], P.alloc[x] / Math.max(...P.alloc), pc(P.alloc[x]), CAT[x]))),
        a.member ? h('div', { class: 'acts' }, btn('Új felosztás', () => a.propose('alloc', { v: al }), { kind: 'pri' })) : null))),
  ];
}

const cond = (label: string, v: number, sub?: string): V => h('div', null, row(label, v, pts(v), v < 0.4 ? 'var(--bad)' : v < 0.6 ? 'var(--warn)' : 'var(--good)'), sub ? h('small', null, sub) : null);
export function infra(a: App): Child {
  const m = a.m!, i = a.i, X = i.infra, need = projectNeed(m, i), nd = (k: string): number => need.find((x) => x.kind === k)?.need ?? 0;
  return [head('Infrastruktúra', 'hangversenytermek, gyakorlótermek, hangszerek, könyvtár, digitális eszközök, igazgatás'),
    h('div', { class: 'pb', key: 'infra' }, grid(
      sec('Hangversenytermek', X.halls.length ? tbl(['Terem', 'Ülőhely', 'Állapot'], X.halls.map((x) => [h('span', null, x.name, x.q ? DOC() : null), num(x.seats), pts(x.cond)])) : empty('Az intézménynek nincs saját hangversenyterme.'), note('A termek neve és befogadóképessége dokumentált, ahol a jelölés mutatja; az állapot modellérték.')),
      sec('Eszközök és épület', cond('Gyakorlótermek állapota', X.roomCond, `${num(X.rooms)} terem`), cond('Hangszerpark minősége', X.instr, `mennyiség a létszámhoz mérten: ${pc(X.instrN)}`), cond('Könyvtár és kottatár', X.lib), cond('Digitális eszközök', X.digital), cond('Épületállapot', X.build)),
      sec('Igazgatás', cond('Tanulmányi hivatal', i.adminQ.study, 'ügyintézés, órarend, vizsgaszervezés'), cond('Gazdasági vezetés', i.adminQ.fin, 'gazdálkodás, pályázatok, beruházások lebonyolítása')),
      sec('Folyamatban lévő beruházások', X.projects.length ? X.projects.map((p) => h('div', { key: p.id, class: 'card' }, h('h4', null, p.name), h('div', { class: 'prog' }, h('i', { style: `width:${Math.round((1 - p.left / p.months) * 100)}%` })), h('small', null, `${fmtM(p.cost, i)} · külső forrás ${pc(p.grant)} · hátravan ${p.left} hónap`))) : empty('Nincs folyamatban beruházás.')),
      sec('Új beruházás', (Object.keys(PROJECTS) as Project['kind'][]).map((k) => h('div', { class: 'card', key: k }, h('h4', null, PROJECTS[k].name, nd(k) > 0.5 ? tag('sürgető') : null), h('p', null, PROJECTS[k].hint), h('small', null, `${PROJECTS[k].months} hónap`),
        a.member ? h('div', { class: 'acts' }, btn('Indítás', () => a.propose('project', { kind: k }), { small: true, off: X.projects.some((p) => p.kind === k) })) : null)), note('A beruházásról a rektor dönt; a költség egy részét külső forrás (állami, alapítványi vagy nemzetközi pályázat) fedezheti.')),
      sec('Évről évre', yfig(a, 'in-c', 'Az infrastruktúra átlagos állapota', ser(i, 'year'), [{ name: 'Állapot', v: ser(i, 'infra') }], { scale: 100, unit: ' pont' })))),
  ];
}
export { MAJOR_HU };
