/** Képernyők: intézményi áttekintés, tanszékek, oktatók, hallgatók. */
import { bars, box, btn, CAT, dimRow, DOC, dt, empty, ev, field, grid, h, head, kv, note, pc, pts, sec, seg, select, spark, stat, tabs, tag, tbl, yr, type Child } from './kit.ts';
import { instBtn, mean, roleText, ser, who, worldMean, yfig } from './view.ts';
import { OPEN_MAX, realInstById, staleLeaderIn } from '../data/db.ts';
import { anchors, researchOf } from '../data/research.ts';
import { countryName } from '../sim/context.ts';
import { ageOf, headcount, liveDepts, staffcount, studentsOf, teachersOf } from '../sim/core.ts';
import { capFirst, FACS, headOf, MAJOR_HU, MAJORS, PAXES, PD, PDIM, plabel, PROG_HU, PROGS, SK, type Major } from '../sim/dims.ts';
import { expenseOf, incomeOf } from '../sim/finance.ts';
import { fmtM, VICE_HU } from '../sim/gov.ts';
import { num } from '../engine/index.ts';
import type { App } from './app.ts';
import type { Inst, MWorld, P } from '../sim/types.ts';

/** A tisztség forrása: a kezdőnapon dokumentált vezető, vagy a szimulációban megválasztott. */
const officeTag = (m: MWorld, i: Inst, p: P | undefined): Child => (!p ? null : p.q && i.rectorSince <= m.start ? tag('dokumentált tisztség', 'doc', `A kezdőnapon hivatalban lévő vezető a nyilvános adatbázis szerint (Wikidata vagy megjelölt kézi sor). Záró dátum nélküli adatot a játék legfeljebb ${OPEN_MAX} évig fogad el.`) : i.rectorSince <= m.start ? tag('generált kezdő vezető', 'sim', 'A kezdőnapra a játék generált szereplőt állított az intézmény élére, mert a nyilvános adatbázis erre a napra nem ad érvényes vezetői adatot.') : tag('szimulált megbízás', 'sim', 'A tisztséget a szimulációban nyerte el: nem valós esemény.'));
const sampled = (i: Inst): Child => (i.ws > 1.01 ? note(`Ezt az intézményt a szimuláció mintával követi: egy szimulált hallgató ${num(i.ws, 1)}, egy oktató ${num(i.wt, 1)} tényleges főt képvisel. Teljes részletességű a kiemelt intézmény.`) : null);

export function overview(a: App): Child {
  const m = a.m!, i = a.i, R = realInstById(i.id), RI = researchOf(i.id), c = m.ctx[i.iso], rank = m.rank.findIndex((x) => x[0] === i.id) + 1, b = i.fin.last, bal = b ? incomeOf(b) - expenseOf(b) : 0, Y = ser(i, 'year'), wm = worldMean(m), rec = m.people[i.rector ?? ''];
  const log = m.chron.filter((x) => x.inst === i.id).slice(-8).reverse(), open = i.proposals.filter((p) => p.state === 'open').length, stale = R ? staleLeaderIn(R, new Date(m.start * 864e5).getUTCFullYear()) : null;
  return [head([i.name, i.q ? DOC() : tag('a játékban alapított', 'sim')], `${i.city}, ${countryName(i.iso)} · alapítva ${i.founded}${i.priv ? ' · magánintézmény' : ''}${i.id === m.focus ? ' · kiemelt intézmény' : ''}`),
    h('div', { class: 'pb', key: 'overview' }, grid(
      h('section', { class: 'sec zfull' }, h('div', { class: 'stats' },
        stat('Hallgatók', num(headcount(i)), i.adm ? `tavaly felvettek: ${num(i.adm.in)}` : undefined, { on: () => a.go('students') }), stat('Oktatók', num(staffcount(i)), `${liveDepts(i).length} tanszék`, { on: () => a.go('teachers') }),
        stat('Presztízs', pts(i.prestige), rank ? `${rank}. a nemzetközi rangsorban` : undefined, { on: () => a.go('intl') }), stat('Hallgatói elégedettség', pts(i.ssat)), stat('Oktatói elégedettség', pts(i.tsat)),
        stat('Tavalyi egyenleg', b ? fmtM(bal, i) : '–', i.fin.austerity ? 'megszorítás van érvényben' : undefined, { on: () => a.go('fin') }), stat('Napirenden', String(open), 'nyitott javaslat', { on: () => a.go('senate') })), sampled(i)),
      sec('Vezetés', kv(capFirst(headOf(i)), [who(a, i.rector), officeTag(m, i, rec)], rec ? `${yr(i.rectorSince)} óta · ${i.rectorTerms}. ciklus${i.head ? ' · a cím a kezdőévre dokumentált megnevezés' : ''}` : 'a tisztség betöltetlen'), kv(`Következő ${headOf(i)}választás`, dt(i.nextRector)),
        Object.entries(i.vices).map(([k, id]) => kv(VICE_HU[k] ?? 'Rektorhelyettes', who(a, id, { tag: true }))), Object.entries(i.deans).map(([k, id]) => kv(`Dékán – ${FACS[k] ?? k}`, who(a, id, { tag: true }))),
        note('A kezdőnap utáni kinevezések és választások a szimuláció eseményei.'), stale ? note(`A nyilvános adatbázis utolsó vezetői adata: ${stale.p.n} (${String(stale.r[1])}, ${String(stale.r[2]).slice(0, 4)}-tól, záró dátum nélkül). ${OPEN_MAX} évnél régebbi lezáratlan adatot a játék nem tekint a kezdőnapon érvényes ténynek, ezért a kezdőnapon generált szereplő került az intézmény élére.`) : null),
      sec(['Pedagógiai profil', btn('Térkép', () => a.go('map'), { small: true, kind: 'ghost' })], h('p', null, h('b', null, plabel(i.pos))), PAXES.map((d) => dimRow(PDIM[d].name, PDIM[d].lo, PDIM[d].hi, i.pos[PD[d]], { ref: wm[PD[d]], from: i.pos0[PD[d]], hint: PDIM[d].note })),
        note('Vastag jelölő: az intézmény most; vékony vonal: a világ átlaga; színes szakasz: elmozdulás a kezdőnap óta. Modellértékek.')),
      sec('Felvételi', i.adm ? [kv('Jelentkezők', num(i.adm.app), `${i.adm.y}. évi felvételi`), kv('Felvettek', num(i.adm.in)), kv('Túljelentkezés', i.adm.in ? `${num(i.adm.app / i.adm.in, 1)}-szeres` : '–'), kv('Külföldi felvettek', num(i.adm.intl)), kv('Ponthatár', pts(i.adm.thr))] : empty('Az első felvételi júliusban zárul.')),
      sec('Létszám és presztízs', yfig(a, 'ov-st', 'Hallgatói létszám', Y, [{ name: 'Hallgatók', v: ser(i, 'students') }], { unit: ' fő', zero: true }), yfig(a, 'ov-pr', 'Presztízs és a végzettek színvonala', Y, [{ name: 'Presztízs', v: ser(i, 'prestige') }, { name: 'Végzettek színvonala', v: ser(i, 'quality') }], { scale: 100, unit: ' pont' })),
      sec(`Környezet: ${countryName(i.iso)}`, kv('Kormány', `${c.gov}. kormány`, `${yr(c.govSince)} óta`), kv('Kulturális költségvetés', pc(c.cultB), 'reálérték a kezdőnaphoz képest'), kv('Felsőoktatási költségvetés', pc(c.eduB), 'reálérték a kezdőnaphoz képest'),
        kv('Felsőoktatási autonómia', pts(c.auton)), kv('Kulturális szabadság', pts(c.freedom)), kv('Infláció', pc(c.infl, 1)), kv('Gazdasági növekedés', pc(c.growth, 1)), c.reform ? kv('Legutóbbi oktatáspolitikai reform', dt(c.reform[0]), c.reform[1]) : null,
        note(c.src === 'gps' ? 'Forrás: a politikai szimuláció (Global Political Simulator 2.0) világállapota; havonta frissül.' : `Forrás: a játék saját környezeti modellje${c.doc ? `; a kiinduló szabadság- és autonómiaértékek dokumentált adatok (V-Dem, ${c.doc})` : '; a kiinduló értékek korszakfeltevések'}.`)),
      sec(['Legutóbbi események', btn('Archívum', () => a.go('archive'), { small: true, kind: 'ghost' })], log.length ? log.map((x, k) => h('div', { key: k }, ev(x.day, x.text))) : empty('Még nincs bejegyzés.')),
      h('section', { class: 'sec zfull' }, R ? box('doc', 'Dokumentált adatok', h('p', null, RI ? `Többforrású kutatás: ${num(RI.stat.facts)} forrásolt adat ${RI.sources.length} forrásból (vezetők, tisztségviselők, szervezet, oktatók, létszámok, képzések, történet); ebből ${num(RI.stat.hiv)} hivatalos forrásból. ` : '', `Név, város, ország és alapítási év: Wikidata (${R.q}); a Wikidata ${R.people.edu} egykori növendéket és ${R.people.emp} oktatót köt az intézményhez.`), RI ? h('div', { class: 'acts' }, btn('A dokumentált adatok és forrásaik', () => { a.set('a-tab', 'doc'); a.set('d-tab', 'src'); a.go('archive'); }, { small: true, kind: 'ghost' })) : null) : null,
        box('mod', 'Becsült és szimulált adatok', h('p', null, i.est ? `${RI && anchors(i.id).length ? 'A kezdőlétszám a dokumentált létszámadatokhoz igazított modellérték; a' : 'A létszám, a'} költségvetés, az infrastruktúra állapota és a pedagógiai profil kiinduló értékei modellbecslések; a kezdőnap utáni minden változás a szimuláció eredménye, nem valós adat és nem előrejelzés.` : 'Az intézmény a játékban jött létre: minden adata a szimuláció eredménye.'))))),
  ];
}

export function depts(a: App): Child {
  const m = a.m!, i = a.i, L = liveDepts(i), T = teachersOf(m, i), S = studentsOf(m, i), facs = [...new Set(L.map((d) => d.fac))], gone = i.depts.filter((d) => d.closed), nm = a.get('dn-name', ''), mj = a.get<Major>('dn-major', 'jazz'), ma = a.get('dm-a', L[0]?.id ?? ''), mb = a.get('dm-b', L[1]?.id ?? '');
  const opts = L.map((d) => [d.id, d.name] as [string, string]);
  return [head('Tanszékek', `${L.length} tanszék ${facs.length} karon`),
    h('div', { class: 'pb', key: 'depts' }, grid(facs.map((f) => sec(FACS[f] ?? f, kv('Dékán', who(a, i.deans[f], { tag: true })), h('div', { class: 'list' }, L.filter((d) => d.fac === f).map((d) => h('button', { key: d.id, type: 'button', class: 'li', onclick: () => a.open('dept', d.id) },
      h('span', { class: 'm' }, h('b', null, d.name), h('small', null, `${m.people[d.head ?? '']?.name ?? 'vezető nélkül'} · ${plabel(d.pos)}`)), h('span', { class: 'e' }, h('b', null, `${num(S.filter((s) => s.dept === d.id).length * i.ws)} hallgató`), `${num(T.filter((t) => t.dept === d.id).length * i.wt)} oktató`)))))),
      gone.length ? sec('Megszűnt és összevont tanszékek', gone.map((d) => kv(d.name, `${d.founded}–${d.closed}`))) : null,
      a.member ? sec('Szervezeti javaslat', box('sim', 'Új tanszék', field('A tanszék neve', nm, (v) => a.set('dn-name', v), { max: 60, ph: 'pl. Jazz Tanszék' }), h('div', { class: 'fr' }, select(mj, MAJORS.map((x) => [x, MAJOR_HU[x]] as [string, string]), (v) => a.set('dn-major', v), 'Szak'), btn('Javaslat a szenátusnak', () => a.propose('dept.new', { name: nm, majors: [mj] }), { kind: 'pri', off: nm.trim().length < 3 }))),
        L.length > 2 ? box('sim', 'Összevonás', h('div', { class: 'fr' }, select(ma, opts, (v) => a.set('dm-a', v), 'Első tanszék'), select(mb, opts, (v) => a.set('dm-b', v), 'Második tanszék'), btn('Javaslat', () => a.propose('dept.merge', { a: ma, b: mb }), { off: ma === mb }))) : null,
        note('A tanszékek alapításáról, összevonásáról és megszüntetéséről a szenátus szavaz.')) : null)),
  ];
}

const SORTS: [string, string][] = [['rank', 'beosztás'], ['name', 'név'], ['fame', 'ismertség'], ['age', 'életkor'], ['load', 'tanítványok']];
export function teachers(a: App): Child {
  const m = a.m!, i = a.i, tab = a.get<'list' | 'schools'>('t-tab', 'list'), dep = a.get<string>('t-dept', ''), sort = a.get<string>('t-sort', 'rank'), all = a.get('t-all', false), T = teachersOf(m, i);
  const L = T.filter((t) => !dep || t.dept === dep).sort((x, y) => (sort === 'name' ? x.name.localeCompare(y.name, 'hu') : sort === 'fame' ? y.fame - x.fame : sort === 'age' ? x.born - y.born : sort === 'load' ? y.t!.load - x.t!.load : (y.t!.office ? 9 : 0) + y.t!.rank - ((x.t!.office ? 9 : 0) + x.t!.rank) || y.fame - x.fame));
  const real = T.filter((t) => t.q).length, show = all ? L : L.slice(0, 80);
  return [head('Oktatók', `${num(staffcount(i))} oktató · átlagéletkor ${num(mean(T.map((t) => ageOf(m, t))), 1)} év`, tabs([['list', 'Oktatók'], ['schools', 'Pedagógiai iskolák', i.schools.length]], tab, (v) => a.set('t-tab', v))),
    h('div', { class: 'pb', key: 'teachers-' + tab }, tab === 'list' ? [
      h('div', { class: 'fr' }, select(dep, [['', 'Minden tanszék'], ...liveDepts(i).map((d) => [d.id, d.name] as [string, string])], (v) => a.set('t-dept', v), 'Tanszék'), select(sort, SORTS.map(([k, l]) => [k, 'Rendezés: ' + l] as [string, string]), (v) => a.set('t-sort', v), 'Rendezés')),
      tbl(['Név', 'Beosztás', 'Tanszék', 'Szak', 'Kor', 'Módszer', 'Tanítvány', 'Ismertség'], show.map((t) => [h('span', null, who(a, t.id, { tag: true })), roleText(m, t).split(', ').slice(0, t.t!.office ? 2 : 1).join(', '), i.depts.find((d) => d.id === t.dept)?.name ?? '–', MAJOR_HU[t.major], `${ageOf(m, t)}${t.ageEst ? '*' : ''}`, m.methods[t.t!.method]?.name ?? '–', num(t.t!.load * i.ws / Math.max(1, i.wt)), pts(t.fame)])),
      L.length > show.length ? h('div', { class: 'acts' }, btn(`Mind a(z) ${L.length} oktató`, () => a.set('t-all', true), { kind: 'ghost' })) : null,
      note(`${real} oktató dokumentált valós személy; a többi generált szereplő. A beosztás, a módszer, a tanítványok száma és az ismertség a szimuláció állapota, illetve modellérték. * a születési év nem dokumentált.`), sampled(i),
    ] : [
      i.schools.length ? grid(i.schools.slice().sort((x, y) => y.share - x.share).map((s, k) => sec([h('i', { class: 'dot', style: `background:${CAT[k % CAT.length]}` }), s.name], kv('Arány az oktatók között', pc(s.share), spark(s.hist)), kv('Vezető alakja', who(a, s.head)), kv('Irány', plabel(s.pos)), kv('Kialakult', String(s.since)),
        PAXES.map((d) => dimRow(PDIM[d].name, PDIM[d].lo, PDIM[d].hi, s.pos[PD[d]], { ref: i.pos[PD[d]] }))))) : empty('Az intézményben még nem különültek el pedagógiai iskolák.'),
      note('A pedagógiai iskolák a generált oktatók álláspontjából, évente újraszámolt csoportok. Valós személy nem tagja és nem vezetője iskolának: saját pedagógiai álláspontot a játék valós személyhez nem rendel. A vékony vonal az intézmény átlaga.'),
    ]),
  ];
}

export function students(a: App): Child {
  const m = a.m!, i = a.i, S = studentsOf(m, i), prog = a.get<string>('s-prog', ''), all = a.get('s-all', false), byMajor = new Map<string, number>(); for (const s of S) byMajor.set(s.major, (byMajor.get(s.major) ?? 0) + 1);
  const L = S.filter((s) => !prog || s.s!.prog === prog).sort((x, y) => y.s!.gpa - x.s!.gpa), show = all ? L : L.slice(0, 80), top = [...byMajor.entries()].sort((x, y) => y[1] - x[1]).slice(0, 12), Y = ser(i, 'year');
  return [head('Hallgatók', `${num(headcount(i))} hallgató · ${pc(S.length ? S.filter((s) => s.home !== i.iso).length / S.length : 0)} külföldi`),
    h('div', { class: 'pb', key: 'students' }, grid(
      h('section', { class: 'sec zfull' }, h('div', { class: 'stats' }, PROGS.map((p) => stat(PROG_HU[p], num(S.filter((s) => s.s!.prog === p).length * i.ws), 'fő')), stat('Tanulmányi átlag', num(mean(S.map((s) => s.s!.gpa)), 2)), stat('Elégedettség', pts(i.ssat)),
        stat('Végzettek tavaly', num(ser(i, 'grads').at(-1) ?? 0)), stat('Lemorzsolódás tavaly', num(ser(i, 'drop').at(-1) ?? 0))), sampled(i)),
      sec('Szakok szerint', bars(top.map(([k, n], x) => ({ name: MAJOR_HU[k as Major], color: CAT[x % CAT.length], v: n * i.ws, val: num(n * i.ws) })), Math.max(1, ...top.map((x) => x[1] * i.ws)))),
      sec('Évről évre', yfig(a, 'st-flow', 'Jelentkezők és felvettek', Y, [{ name: 'Jelentkezők', v: ser(i, 'app') }, { name: 'Felvettek', v: ser(i, 'in') }], { unit: ' fő', zero: true }), yfig(a, 'st-intl', 'Külföldi hallgatók aránya', Y, [{ name: 'Külföldi hallgatók', v: ser(i, 'intl') }], { scale: 100, unit: '%', zero: true })),
      h('section', { class: 'sec zfull' }, h('h3', null, 'Névsor'), h('div', { class: 'fr' }, seg([['', 'mind'], ...PROGS.map((p) => [p, PROG_HU[p]] as [string, string])], prog, (v) => a.set('s-prog', v), 'Képzés')),
        tbl(['Név', 'Képzés', 'Évf.', 'Szak', 'Tanára', 'Átlag', 'Technika', 'Zeneiség', 'Kreativitás'], show.map((s) => [h('span', null, who(a, s.id, { tag: true })), s.s!.prog, s.s!.year, MAJOR_HU[s.major], h('span', null, who(a, s.s!.teacher)), num(s.s!.gpa, 2), pts(s.sk[SK.tech]), pts(s.sk[SK.mus]), pts(s.sk[SK.creat])])),
        L.length > show.length ? h('div', { class: 'acts' }, btn(`Mind a(z) ${L.length} hallgató`, () => a.set('s-all', true), { kind: 'ghost' })) : null,
        note('A hallgatók generált szereplők: a játék nem gyűjt adatot ma tanuló, valós hallgatókról. A történelmi kezdőéveknél kizárólag olyan egykori növendékek szerepelnek valós személyként, akiknek a tanulmányai nyilvános forrásban dokumentáltak. A képességértékek modellértékek.')))),
  ];
}
export { instBtn };
