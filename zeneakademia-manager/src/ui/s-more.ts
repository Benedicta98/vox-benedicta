/** Részletlapok (személy, tanszék, módszer, javaslat) és a játék képernyői: pályám, mentések, beállítások. */
import { docMethod } from '../sim/staff.ts';
import { box, btn, dimRow, DOC, dt, empty, ev, field, grid, h, head, kv, meter, note, pc, pts, row, sec, seg, select, slider, stat, tag, toggle, yr, type Child, type V } from './kit.ts';
import { propCard } from './s-work.ts';
import { instBtn, roleText, who } from './view.ts';
import { describeRec, factOf, MANUAL_SOURCE, person as dbPerson, pupilsOf, nameOf, recMeta, recordsUntil } from '../data/db.ts';
import { srcLine } from './s-research.ts';
import { profileDoc, profileModel, profileSim } from './s-profile.ts';
import { countryName } from '../sim/context.ts';
import { ageOf, deptOf, liveDepts, studentsOf, teachersOf } from '../sim/core.ts';
import { AREA_HU, AREAS, capFirst, headOf, viceBase, viceTitle, MAJOR_HU, MAJORS, type Major, PATH, PATHS, PAXES, PD, PDIM, PDIMS, plabel, PROG_HU, RANKS, SKILL_HU, SKILLS, STYLE_HU, STYLES, TRAIT_HU, TRAITS } from '../sim/dims.ts';
import { canFound } from '../sim/found.ts';
import { fmtM, genreTopic, VICE_HU, votersOf } from '../sim/gov.ts';
import { TOPIC_HU } from '../sim/adims.ts';
import { MDIMS } from '../sim/methods.ts';
import { canTake, ROLE_HU, roleOf, type Role } from '../sim/player.ts';
import { num } from '../engine/index.ts';
import type { App, Sheet } from './app.ts';
import type { P } from '../sim/types.ts';

const skills = (p: P): V[] => SKILLS.map((s, k) => row(SKILL_HU[s], p.sk[k], pts(p.sk[k])));
function personSheet(a: App, id: string): [string, Child] {
  const m = a.m!, p = m.people[id]; if (!p) return ['Szereplő', empty('Ez a szereplő már nem szerepel a szimulációban.')];
  const R = dbPerson(p.q), y0 = yr(m.start), i = m.insts[p.inst ?? ''], me = a.me, mine = me && me.inst ? m.insts[me.inst] : undefined, d = i ? deptOf(i, p.dept) : undefined, x = p.t ? m.methods[p.t.method] : undefined;
  const recs = R ? recordsUntil(R, y0).filter((r) => r[0] !== 'mem').slice(0, 44) : [], pup = R ? pupilsOf(R.q).slice(0, 40) : [], top = p.taste.map((v, k) => [v, k]).sort((u, w) => w[0] - u[0]).slice(0, 3), vo = a.get<string>('ap-of', 'edu');
  const rels = p.q ? [] : Object.entries(p.rel).map(([k, v]) => [m.people[k], v] as [P | undefined, number]).filter(([o, v]) => o && !o.q && Math.abs(v) >= 25).sort((u, w) => Math.abs(w[1]) - Math.abs(u[1])).slice(0, 6);
  return [p.name, [
    h('p', null, h('b', null, roleText(m, p)), p.q ? tag('dokumentált valós személy', 'doc') : tag('generált szereplő', 'sim'), p.you ? tag('te', 'you') : null),
    R ? box('doc', 'Dokumentált pálya', R.orig ? kv('Név a forrásban', R.orig, R.nowd ? 'a latin betűs alak ennek átírása: a kutatás nem talált latin betűs forrást a névre' : 'a forrás írásmódja') : null, kv('Született', R.b ?? 'nem ismert'), R.maj.length ? kv('Szakterület', R.maj.map((k) => MAJOR_HU[k]).join(', ')) : null, recs.map((r, k) => { const t = describeRec(r), x = factOf(r); return h('div', { key: k, class: 'rf' }, kv(t[0], t[1] || '–', x ? undefined : t[2] !== 'Wikidata' ? t[2] : R.nowd ? undefined : 'Wikidata'), x ? srcLine(x.I, x.f) : null); }),
      pup.length ? kv('Dokumentált tanítványai', pup.map(nameOf).join(', ')) : null,
      h('p', { class: 'note' }, ...(R.nowd && R.o.some((r) => recMeta(r).res) ? ['A személy adatai a többforrású kutatásból valók: a forrás, az idézet és az ellenőrzöttség a sorok alatt nyitható meg. Azonosítható Wikidata-eleme nincs, ezért róla csak a forrásokban közölt szakmai adat szerepel'] : R.nowd ? ['Forrás: ', h('a', { href: MANUAL_SOURCE.url, target: '_blank', rel: 'noopener' }, MANUAL_SOURCE.name), ' (kézi sor). A személynek nincs azonosítható Wikidata-eleme, ezért róla csak az ott közölt adat szerepel'] : [R.o.some((r) => recMeta(r).res) ? 'A forrással jelölt sorok a többforrású kutatásból valók (ezek élveznek elsőbbséget), a többi a Wikidatából' : 'Forrás: Wikidata', ` (${R.q}), `, h('a', { href: `https://www.wikidata.org/wiki/${R.q}`, target: '_blank', rel: 'noopener' }, 'adatlap')]), `. A kezdőév (${y0}) utáni valós pálya itt nem jelenik meg: onnantól a szimuláció a saját útját járja, és eltérhet a valóságtól.`)) : null,
    profileDoc(p),
    box('sim', 'A szimulációban', i ? kv('Intézmény', instBtn(a, i.id), d?.name) : null, kv('Életkor', `${ageOf(m, p)} év`, p.ageEst ? 'a születési év nem dokumentált: feltevés' : undefined),
      p.t ? [kv('Beosztás', RANKS[p.t.rank], p.q && p.t.since < m.start ? `a modell feltevése: ${yr(p.t.since)} óta tanít itt (a dokumentált időszak, ha van, fent szerepel)` : `${yr(p.t.since)} óta tanít itt`), p.t.office ? kv('Tisztség', p.t.office === 'vice' ? VICE_HU[p.t.of ?? ''] ?? 'rektorhelyettes' : p.t.office === 'rector' ? headOf(i) : ROLE_HU[p.t.office], p.q ? 'a kezdőnapon dokumentált, vagy a szimulációban elnyert megbízás' : undefined) : null,
        x ? kv('Tanítási módszer', h('button', { type: 'button', class: 'pl', onclick: () => a.open('method', x.id) }, x.name), p.q ? (docMethod(p) === x.id ? 'a dokumentált szakmai profilja egyértelműen erre mutat (modellbesorolás, nem a személy saját megnevezése)' : 'a tanszéke többségi módszere (valós személyhez a program forrás nélkül nem rendel saját módszerválasztást)') : `${Math.round((p.t.mexp ?? 0) / 12)} éve`) : null,
        p.t.school && i ? kv('Pedagógiai iskola', i.schools.find((s) => s.id === p.t!.school)?.name ?? '–') : null, kv('Tanítványok', num(p.t.load)), kv('Hangversenyek, művek, pályázatok', `${p.t.concerts} · ${p.t.works} · ${p.t.grants}`, 'a szimuláció kezdete óta')] : null,
      p.s ? [kv('Képzés', `${PROG_HU[p.s.prog]}, ${p.s.year}. évfolyam`, `${p.s.credits} kredit`), kv('Főtárgytanár', who(a, p.s.teacher, { tag: true })), kv('Tanulmányi átlag', num(p.s.gpa, 2)), kv('Hangversenyek, művek', `${p.s.concerts} · ${p.s.works}`), p.s.exch ? kv('Részképzésen', instBtn(a, p.s.exch.at), `${dt(p.s.exch.until)}-ig`) : null] : null,
      p.a ? [kv('Pálya', PATH[p.a.path]?.name ?? '–', `${yr(p.a.since)} óta${p.a.abroad ? ' · külföldön' : ''}`), kv('Siker a saját pálya mércéjén', pts(p.a.success)), p.a.from ? kv('Itt végzett', instBtn(a, p.a.from, true), PROG_HU[p.a.deg]) : null] : null,
      profileSim(p),
      p.masters?.length ? kv('Tanárai a szimulációban', p.masters.map((q, k) => [k ? ', ' : '', who(a, q)])) : null,
      p.log.length ? p.log.slice().reverse().map((l, k) => h('div', { key: k }, ev(l[0], l[1]))) : h('p', { class: 'note' }, 'A szimulációban még nem történt vele említésre méltó esemény.')),
    box('mod', 'Játékértékek (modell)', skills(p), kv('Ismertség', pts(p.fame)), kv('Művészeti érdeklődés', top.map(([v, k]) => `${STYLE_HU[STYLES[k]]} ${pc(v)}`).join(', ')),
      p.q ? h('p', { class: 'note' }, 'A valós személyek játékértékei a dokumentált pályából (tanított évek, tanítványok, tisztségek, ismertség), átlátható szabályokkal számolt modellértékek: nem tények és nem értékítéletek. Jellemvonást a játék valós személyhez nem rendel; szakmai álláspontot csak dokumentált nyilvános megnyilvánulás alapján, forrással.')
        : [TRAITS.map((t, k) => row(TRAIT_HU[t], p.tr[k], pts(p.tr[k]))), p.pos ? [h('p', null, h('b', null, 'Pedagógiai álláspont: '), plabel(p.pos)), PAXES.map((q) => dimRow(PDIM[q].name, PDIM[q].lo, PDIM[q].hi, p.pos![PD[q]], { ref: i?.pos[PD[q]] }))] : null,
          rels.length ? [h('p', null, h('b', null, 'Szakmai viszonyok')), rels.map(([o, v], k) => h('div', { key: k }, kv(who(a, o!.id), v > 0 ? 'szövetséges' : 'ellenfél', String(Math.round(v)))))] : null],
      profileModel(p)),
    me && me.id !== p.id ? h('div', { class: 'acts' },
      me.s && p.t && p.inst === me.inst && p.major === me.major && me.s.teacher !== p.id ? btn('Őt kérem főtárgytanáromnak', () => a.cmd({ k: 'teacher', id: p.id }), { kind: 'pri' }) : null,
      me.t && mine && p.t && p.inst !== me.inst && (mine.rector === me.id || me.t.office === 'head' || me.t.office === 'dean') ? btn('Meghívom az intézményembe', () => a.cmd({ k: 'offer', who: p.id })) : null,
      me.t && mine && mine.rector === me.id && p.t && p.inst === me.inst ? [select(vo, Object.keys(VICE_HU).map((k) => [k, capFirst(viceTitle(mine, k))] as [string, string]), (v) => a.set('ap-of', v), 'Terület'), btn(`Kinevezem: ${viceBase(mine)}`, () => a.cmd({ k: 'appoint', of: vo, who: p.id }))] : null) : null,
    !a.char && canTake(p) ? h('div', { class: 'acts' }, btn('Ezzel a szereplővel játszom', () => a.join({ k: 'take', who: p.id }), { kind: 'pri', ico: 'play' })) : null,
    m.sandbox && p.kind === 'teacher' && p.t && !p.you ? box('sim', 'Homokozó', h('div', { class: 'acts' }, p.inst !== a.i.id ? btn(`Áthívom ide: ${a.i.short}`, () => a.cmd({ k: 'sandbox', op: 'hire', inst: a.i.id, who: p.id })) : btn('Kinevezés a Homokozó képernyőn', () => { a.set('sb-tab', 'lead'); a.set('sb-who', p.id); a.go('sandbox'); })),
      p.q ? h('p', { class: 'note' }, 'Valós személy áthívása vagy kinevezése a játékos beavatkozása: a krónika jelzi, hogy nem dokumentált tény. A dokumentált álláspontja, a szakmai profilja és a jellemzői a homokozóban sem írhatók át.') : null) : null,
  ]];
}
function deptSheet(a: App, id: string): [string, Child] {
  const m = a.m!, i = a.i, d = i.depts.find((x) => x.id === id); if (!d) return ['Tanszék', empty('Nincs ilyen tanszék.')];
  const T = teachersOf(m, i).filter((t) => t.dept === d.id).sort((x, y) => y.t!.rank - x.t!.rank || y.fame - x.fame), S = studentsOf(m, i).filter((s) => s.dept === d.id), me = a.me, isHead = !!me && d.head === me.id, mid = a.get<string>('dp-m', d.method ?? 'master'), f = a.get<number>('dp-f', 0), t = a.get<number>('dp-t', 1), ao = AREAS.map((k, x) => [String(x), AREA_HU[k]] as [string, string]);
  return [d.name, [
    box('sim', 'A tanszék ma', kv('Tanszékvezető', who(a, d.head, { tag: true })), kv('Oktatók', num(T.length * i.wt)), kv('Hallgatók', num(S.length * i.ws)), kv('Szakok', d.majors.map((k) => MAJOR_HU[k]).join(', ')), kv('Alapítva', String(d.founded), d.from?.length ? `elődei: ${d.from.map((q) => i.depts.find((x) => x.id === q)?.name ?? q).join(', ')}` : undefined),
      d.method ? kv('Támogatott módszer', m.methods[d.method]?.name ?? '–') : null, d.cur?.some((v) => Math.abs(v) > 0.001) ? kv('Tantervi eltérés', AREAS.map((k, x) => ((d.cur![x] ?? 0) ? `${AREA_HU[k].toLowerCase()} ${d.cur![x] > 0 ? '+' : '−'}${Math.abs(Math.round(d.cur![x] * 100))}` : '')).filter(Boolean).join(', ')) : null),
    box('mod', `Pedagógiai profil: ${plabel(d.pos)}`, [...PAXES, 'breadth' as const].map((q) => dimRow(PDIM[q].name, PDIM[q].lo, PDIM[q].hi, d.pos[PD[q]], { ref: i.pos[PD[q]] })), h('p', { class: 'note' }, 'A tanszék profilja a tagok befolyással súlyozott átlaga; a vékony vonal az intézmény egésze.')),
    sec('Oktatók', T.map((p) => kv(who(a, p.id, { tag: true }), RANKS[p.t!.rank], m.methods[p.t!.method]?.name))),
    isHead || a.direct ? box('sim', a.direct ? 'Tanszéki szabályok (homokozó: azonnal életbe lépnek)' : 'Tanszékvezetői javaslatok', h('div', { class: 'fr' }, select(mid, Object.values(m.methods).map((x) => [x.id, x.name] as [string, string]), (v) => a.set('dp-m', v), 'Módszer'), btn('A tanszék támogatott módszere', () => a.propose('deptmethod', { dept: d.id, id: mid }))),
      h('div', { class: 'fr' }, select(String(t), ao, (v) => a.set('dp-t', +v), 'Több'), select(String(f), ao, (v) => a.set('dp-f', +v), 'Kevesebb'), btn('Tanszéki tantervi eltérés', () => a.propose('deptcur', { dept: d.id, from: f, to: t }), { off: f === t }))) : null,
    a.member && liveDepts(i).length > 2 && !d.closed ? h('div', { class: 'acts' }, btn('Javaslat a tanszék megszüntetésére', () => a.propose('dept.close', { id: d.id }), { kind: 'danger', small: true })) : null,
  ]];
}
function methodSheet(a: App, id: string): [string, Child] {
  const m = a.m!, i = a.i, x = m.methods[id]; if (!x) return ['Módszer', empty('Nincs ilyen módszer.')]; const T = teachersOf(m, i), sh = T.length ? T.filter((t) => t.t!.method === x.id).length / T.length : 0, me = a.me;
  return [x.name, [h('p', null, x.desc || 'A játékban kidolgozott módszer.'),
    box('sim', 'Elterjedtség', kv(`${i.short}: az oktatók közül ezzel tanít`, pc(sh), meter(sh)), kv('Intézményi támogatás', i.pol.methods[x.id] === 2 ? 'bevezetve' : i.pol.methods[x.id] === 1 ? 'kísérleti program' : 'nincs'), kv('Eredete', x.built ? (x.since ? `${x.since} óta terjed` : 'a kezdetektől') : [who(a, x.by), ` (${x.since})`])),
    box('mod', 'Helye a pedagógiai térben', MDIMS.map((q, k) => dimRow(PDIM[q].name, PDIM[q].lo, PDIM[q].hi, x.pos[k], { ref: i.pos[PD[q]] })), h('p', { class: 'note' }, 'A vékony vonal az intézmény jelenlegi profilja.')),
    box('mod', 'Hatás a fejlődésre', SKILLS.map((s, k) => kv(SKILL_HU[s], `${x.fx[k] >= 1 ? '+' : '−'}${Math.abs(Math.round((x.fx[k] - 1) * 100))}%`)), kv('Hallgatói elégedettség', `${x.well >= 0 ? '+' : '−'}${Math.abs(Math.round(x.well * 100))}`), kv('Terhelés', `${x.stress >= 0 ? '+' : '−'}${Math.abs(Math.round(x.stress * 100))}`), kv('Szükséges tanári felkészültség', pts(x.need), 'pedagógiai készség'), kv('Óraigény', pc(x.time), 'a szokásoshoz képest'),
      h('p', { class: 'note' }, 'Kiinduló hatások jól felkészült tanárnál; a tényleges hatás a tanár pedagógiai készségétől, a módszerrel töltött évektől, a tantervtől és az eszközöktől is függ.')),
    h('div', { class: 'acts' }, me?.t && me.t.method !== x.id ? btn('Ezzel a módszerrel tanítok', () => a.cmd({ k: 'method.use', id: x.id }), { kind: 'pri' }) : null, a.member && (i.pol.methods[x.id] ?? 0) < 2 ? btn((i.pol.methods[x.id] ?? 0) ? 'Intézményi bevezetés' : 'Kísérleti program', () => a.propose('method', { id: x.id, level: (i.pol.methods[x.id] ?? 0) + 1 })) : null),
  ]];
}
function propSheet(a: App, id: string): [string, Child] {
  const m = a.m!, i = Object.values(m.insts).find((o) => o.proposals.some((p) => p.id === id)), pr = i?.proposals.find((p) => p.id === id); if (!i || !pr) return ['Javaslat', empty('A javaslat már nincs a nyilvántartásban.')];
  const roll = Object.entries(pr.roll ?? {}), grp = (v: number): Child => { const L = roll.filter(([, x]) => Math.sign(x) === v); return L.length ? L.map(([q], k) => [k ? ', ' : '', who(a, q)]) : '–'; }, sh = PDIMS.map((d, k) => [d, pr.shift[k] ?? 0] as const).filter(([, v]) => Math.abs(v) >= 0.004);
  return ['Javaslat', [propCard(a, pr), kv('Benyújtva', dt(pr.day)), kv(pr.state === 'open' ? 'Döntés várható' : 'Döntés', dt(pr.due)), pr.cost ? kv(pr.cost > 0 ? 'Éves többletköltség' : 'Éves megtakarítás', fmtM(Math.abs(pr.cost), i)) : null,
    sh.length ? box('mod', 'Hatás a pedagógiai profilra, ha elfogadják', sh.map(([d, v]) => kv(PDIM[d].name, `${v > 0 ? '+' : '−'}${num(Math.abs(v) * 100, 1)} pont`, v > 0 ? PDIM[d].hi : PDIM[d].lo))) : null,
    pr.state === 'open' ? kv('Szavazásra jogosult', `${votersOf(m, i, pr).length} fő`) : null,
    roll.length ? box('sim', 'Név szerinti szavazás (szimulált)', kv('Igen', grp(1)), kv('Nem', grp(-1)), kv('Tartózkodott', grp(0)), pr.unk?.length ? kv('Nem szavazott', pr.unk.map((q, k, l) => [who(a, q), k < l.length - 1 ? ', ' : '']), 'a kérdésben nincs ismert (dokumentált) álláspontja: a program nem ad a szájába véleményt') : null) : null,
    genreTopic(pr) ? h('p', { class: 'note' }, `Műfaji kérdés (${TOPIC_HU[genreTopic(pr)!.t]}): a szavazók a szakmai profiljuk szerint döntenek. A valós személyek közül csak az szavaz, akinek a kérdésről dokumentált nyilvános megnyilvánulása van; a szavazat szimulált esemény, nem a valós személy tényleges döntése.`) : null]];
}
export function sheet(a: App, s: Sheet): [string, Child] { return s.k === 'person' ? personSheet(a, s.id) : s.k === 'dept' ? deptSheet(a, s.id) : s.k === 'method' ? methodSheet(a, s.id) : propSheet(a, s.id); }

const ACTS: [string, string, string, ('student' | 'teacher' | 'alum')[]][] = [['practice', 'Gyakorlás', 'technika, de nő a terhelés', ['student', 'teacher', 'alum']], ['study', 'Elemzés, olvasás', 'elmélet és művészi intelligencia', ['student', 'teacher', 'alum']], ['teach', 'Módszertani munka', 'pedagógiai készség', ['teacher']], ['concert', 'Hangverseny', 'ismertség és kapcsolatok', ['student', 'teacher', 'alum']], ['compose', 'Komponálás', 'új mű', ['student', 'teacher', 'alum']], ['ensemble', 'Együttes alapítása', 'társak a saját intézményből', ['student', 'teacher']], ['network', 'Kapcsolatépítés', 'szakmai kapcsolatok', ['student', 'teacher', 'alum']], ['rest', 'Pihenés', 'csökken a terhelés', ['student', 'teacher', 'alum']]];
const FOCUS = ['Gyakorlás', 'Kamarazene', 'Elmélet', 'Alkotás', 'Kapcsolatépítés'];
export const ROLE_NOTE: Record<Role, string> = { observer: 'nincs karakter: a világ magától él', student: 'felvételtől a diplomáig, aztán pályaválasztás', teacher: 'tanítás, saját módszer, pályázatok', head: 'egy tanszék élén: módszer, tantervi eltérés', dean: 'egy kar élén, a szenátus tagjaként', vice: 'a rektor helyetteseként, javaslattételi joggal', rector: 'az intézmény élén: költségvetés, beruházás, kinevezések' };
const JOIN: Role[] = ['student', 'teacher', 'head', 'dean', 'vice', 'rector'];
/** Megfigyelő mód: a világ magától él. Ha van karakter, a gép viszi, és vissza lehet térni hozzá; ha nincs, be lehet lépni a játékba. */
function observer(a: App): Child {
  const m = a.m!, c = a.char, pl = m.player, v = a.i, role = a.get<Role>('jn-r', 'teacher'), name = a.get<string>('jn-n', ''), sex = a.get<0 | 1>('jn-x', 1), major = a.get<Major>('jn-m', 'piano');
  return [head('Megfigyelő mód', c ? 'a karakteredet a gép viszi' : 'a világ magától él'), h('div', { class: 'pb', key: 'career-obs' }, grid(
    sec('Hogyan működik', h('p', null, c ? 'Megfigyelő módban a világ magától él, és a karakteredet is a gép viszi: szavaz, dönt és halad a pályáján, ahogy a többi szereplő. Az idő nem áll meg a rád váró ügyeknél. Bármikor visszatérhetsz hozzá: onnan folytatod, ahová közben jutott.' : 'Megfigyelő módban nincs játékos karakter: az oktatók, a hallgatók, a szenátusok és a rektorok maguk hozzák a döntéseiket. Az idő a felső sávban indítható; a „+1 év” gomb egy tanévet léptet.'),
      h('p', null, 'A kiemelt intézményt a szimuláció teljes részletességgel követi; a Nemzetközi kapcsolatok képernyőn bármelyik intézmény megtekinthető, és a megfigyelés áthelyezhető.'), kv('Kiemelt intézmény', instBtn(a, m.focus)),
      note('A megfigyelő mód a felső sáv szem ikonjával bármikor be- és kikapcsolható.')),
    c && pl ? sec('A karaktered', kv('Név', who(a, c.id)), kv('Szerep', roleText(m, c)), kv('Intézmény', c.inst && m.insts[c.inst] ? instBtn(a, c.inst) : 'jelenleg intézményen kívül'),
      h('div', { class: 'acts', style: 'margin-top:10px' }, btn('Vissza a karakteremhez', () => a.observe(false), { kind: 'pri', ico: 'play' }), btn('Elengedem a karakteremet', () => a.cmd({ k: 'release' }), { kind: 'quiet' })),
      note('Ha elengeded, a szimuláció közönséges szereplője lesz; utána új szereplővel léphetsz be, vagy átvehetsz egy meglévőt (akár őt magát is).'),
      pl.log.length ? [h('p', { style: 'margin-top:18px' }, h('b', null, 'A pályanapló legutóbbi bejegyzései')), pl.log.slice(-6).reverse().map((l, k) => h('div', { key: k }, ev(l.day, l.text)))] : null)
    : sec('Belépés a játékba', h('p', null, 'Bármikor beléphetsz egy új, generált szereplővel: a megtekintett intézménybe érkezel, a választott szerepben.'), kv('Intézmény', v.name, 'a felső sávban vagy a Nemzetközi kapcsolatok képernyőn váltható'),
      h('div', { class: 'rolegrid', style: 'margin-top:10px' }, JOIN.map((r) => h('button', { key: r, type: 'button', class: r === role ? 'on' : '', 'aria-pressed': r === role ? 'true' : 'false', onclick: () => a.set('jn-r', r) }, h('b', null, ROLE_HU[r]), h('small', null, ROLE_NOTE[r])))),
      h('div', { class: 'fr', style: 'margin-top:12px' }, field('A karaktered neve', name, (x) => a.set('jn-n', x), { max: 40, ph: 'ha üres, a játék ad nevet' }), h('label', { class: 'field' }, h('span', null, 'Szak'), select(major, MAJORS.map((x) => [x, MAJOR_HU[x]] as [string, string]), (x) => a.set('jn-m', x), 'Szak')), h('label', { class: 'field' }, h('span', null, 'Megszólítás'), seg([[1, 'nő'], [0, 'férfi']], sex, (x) => a.set('jn-x', x)))),
      h('div', { class: 'acts' }, btn(`Belépek: ${v.short}`, () => a.join({ k: 'join', inst: v.id, role, name, sex, major }), { kind: 'pri', ico: 'play' })),
      role !== 'student' && role !== 'teacher' ? note('Vezetőként a hivatalban lévő helyére lépsz: ez a játék feltétele, nem dokumentált tény.') : null,
      note('Meglévő generált szereplő is átvehető: a szereplő lapján az „Ezzel a szereplővel játszom” gombbal. Valós személy nem vehető át.'))))];
}
export function career(a: App): Child {
  const m = a.m!, pl = m.player, p = a.me, v = a.i;
  if (!pl || !p) return observer(a);
  const role = roleOf(m), i = m.insts[p.inst ?? ''], kind = p.kind === 'gone' ? 'alum' : p.kind, votes = i ? i.proposals.filter((x) => x.state === 'open' && x.mine && x.roll?.[p.id] === undefined) : [], fo = a.get<number[]>('cf', pl.focus), cf = canFound(m, p), fn = a.get<string>('fd-n', ''), fc = a.get<string>('fd-c', ''), fi = a.get<string>('fd-i', p.home), np = a.get<string>('np', p.a?.path ?? 'teacher');
  const paths = PATHS.filter((d) => (!d.majors || d.majors.includes(p.major)) && !(d.not ?? []).includes(p.major));
  return [head([p.name, tag('te', 'you')], roleText(m, p)), h('div', { class: 'pb', key: 'career' }, grid(
    pl.inbox.length || votes.length ? h('section', { class: 'sec zfull' }, h('h3', null, 'Döntésre vár'), pl.inbox.map((d) => h('div', { class: 'card hot', key: d.id }, h('h4', null, d.title), h('p', null, d.body), h('small', null, `határidő: ${dt(d.due)}`), d.options.map((o) => h('button', { key: o.id, type: 'button', class: 'opt', onclick: () => a.cmd({ k: 'decide', id: d.id, opt: o.id }) }, h('b', null, o.label), o.hint ? h('small', null, o.hint) : null)))), votes.map((x) => propCard(a, x))) : null,
    h('section', { class: 'sec zfull' }, h('div', { class: 'stats' }, stat('Szerep', ROLE_HU[role]), stat('Intézmény', i ? i.short : '–', i ? undefined : 'jelenleg intézményen kívül'), stat('Ismertség', pts(p.fame)), stat('Elégedettség', pts(p.sat)), p.s ? stat('Tanulmányi átlag', num(p.s.gpa, 2), `terhelés ${pts(p.s.stress)}`) : null, p.a ? stat('Siker a pályán', pts(p.a.success), PATH[p.a.path]?.name) : null, stat('Cselekvési pont', String(pl.actions), 'ebben a hónapban'))),
    sec('E havi tevékenység', ACTS.filter((x) => x[3].includes(kind as never)).map(([k, l, s]) => h('button', { key: k, type: 'button', class: 'opt', disabled: pl.actions <= 0, onclick: () => a.cmd({ k: 'act', what: k }) }, h('b', null, l), h('small', null, s))), toggle('A hétköznapi döntéseket a gép viszi', pl.auto, (on) => a.cmd({ k: 'auto', on }, true), 'az idő nem áll meg a szavazásoknál és a kisebb ügyeknél')),
    p.s ? sec('Időbeosztás', FOCUS.map((l, k) => slider(l, fo[k], 0.02, 0.8, 0.02, (q) => a.set('cf', fo.map((w, j) => (j === k ? q : w))), (q) => pc(q / fo.reduce((s, w) => s + w, 0)))), h('div', { class: 'acts' }, btn('Beállítom', () => a.cmd({ k: 'focus', v: fo }), { kind: 'pri' })), note('Az időbeosztás a tanterv és a tanárod módszere mellett alakítja, miben fejlődsz.')) : null,
    sec('Képességek', skills(p), note('Modellértékek 0 és 100 között.')),
    sec('Pályázatok és karrier', p.t && i ? [p.t.office === 'rector' ? null : h('button', { type: 'button', class: 'opt', onclick: () => a.cmd({ k: 'apply', kind: 'head' }) }, h('b', null, 'Tanszékvezetői pályázat'), h('small', null, 'a saját tanszékeden; a tanszék oktatói szavaznak')), p.t.office === 'rector' ? null : h('button', { type: 'button', class: 'opt', onclick: () => a.cmd({ k: 'apply', kind: 'dean' }) }, h('b', null, 'Dékáni pályázat'), h('small', null, 'a karod tanszékvezetői és szenátorai szavaznak')),
      h('button', { type: 'button', class: 'opt', onclick: () => a.cmd({ k: 'apply', kind: 'rector', inst: i.id }) }, h('b', null, 'Indulás a rektorválasztáson'), h('small', null, `a következő választás: ${dt(i.nextRector)}`)), p.t.office ? h('button', { type: 'button', class: 'opt', onclick: () => a.cmd({ k: 'resign', what: 'office' }) }, h('b', null, 'Lemondok a tisztségemről')) : null] : null,
      v.id !== p.inst ? [p.kind !== 'student' ? h('button', { type: 'button', class: 'opt', onclick: () => a.cmd({ k: 'apply', kind: 'job', inst: v.id }) }, h('b', null, `Oktatói pályázat: ${v.short}`), h('small', null, 'a megtekintett intézménybe')) : null, p.kind !== 'teacher' ? h('button', { type: 'button', class: 'opt', onclick: () => a.cmd({ k: 'apply', kind: 'admission', inst: v.id }) }, h('b', null, `Felvételi jelentkezés: ${v.short}`), h('small', null, 'a megtekintett intézménybe')) : null] : note('Másik intézménybe úgy pályázhatsz, hogy a Nemzetközi kapcsolatok képernyőn megnyitod, majd ide visszatérsz.'),
      p.a ? h('div', { class: 'fr' }, select(np, paths.map((d) => [d.id, d.name] as [string, string]), (x) => a.set('np', x), 'Pálya'), btn('Pályát váltok', () => a.cmd({ k: 'path', id: np }), { off: np === p.a.path })) : null,
      pl.apps.length ? pl.apps.slice(-5).map((x, k) => h('div', { key: k }, kv(x.kind === 'job' ? 'Oktatói pályázat' : x.kind === 'admission' ? 'Felvételi' : x.kind === 'rector' ? 'Rektorjelöltség' : x.kind === 'dean' ? 'Dékáni pályázat' : 'Tanszékvezetői pályázat', m.insts[x.inst]?.short ?? '–', dt(x.day)))) : null),
    sec('Saját intézmény alapítása', cf.ok ? box('sim', 'Új zeneakadémia', field('Név', fn, (x) => a.set('fd-n', x), { max: 60 }), field('Város', fc, (x) => a.set('fd-c', x), { max: 40 }), h('div', { class: 'fr' }, select(fi, Object.keys(m.ctx).map((k) => [k, countryName(k)] as [string, string]), (x) => a.set('fd-i', x), 'Ország'), btn('Megalapítom', () => a.cmd({ k: 'found', name: fn, city: fc, iso: fi }), { kind: 'pri', off: fn.trim().length < 3 || fc.trim().length < 2 })),
      h('p', { class: 'note' }, 'Kis magánintézmény jön létre a saját pedagógiai álláspontoddal; az első oktatók a szakmai körödből kerülnek ki, te leszel a rektor.')) : h('p', { class: 'note' }, cf.why)),
    sec('Megfigyelő mód', h('p', null, 'Bármikor megfigyelőre válthatsz: a karakteredet addig a gép viszi, te pedig szabadon nézheted bármelyik intézményt. Amikor visszatérsz, onnan folytatod, ahová a karaktered közben jutott.'),
      h('div', { class: 'acts' }, btn('Megfigyelő módba váltok', () => a.observe(true)), btn('Elengedem a karakteremet', () => a.cmd({ k: 'release' }), { kind: 'quiet' })), note('Elengedés után a karaktered a szimuláció közönséges szereplője lesz; megfigyelőként bármikor beléphetsz új szereplővel, vagy átvehetsz egy meglévőt.')),
    sec('Pályanapló', pl.log.length ? pl.log.slice(-40).reverse().map((l, k) => h('div', { key: k }, ev(l.day, l.text))) : empty('Még üres.'))))];
}
export function saves(a: App): Child {
  return [head('Mentések', a.store.persistent ? 'a böngésző tárolójában' : 'a tárolás ebben a böngészőben nem tartós: fájlba mentve megőrizhető'), h('div', { class: 'pb', key: 'saves' }, grid(
    sec('Játékállás', h('div', { class: 'acts' }, btn('Mentés most', () => void a.save(false), { kind: 'pri', ico: 'save' }), btn('Mentés fájlba', () => void a.exportFile()), h('label', { class: 'btn ghost' }, 'Betöltés fájlból', h('input', { type: 'file', accept: '.zmsave,.txt', style: 'display:none', onchange: (e: Event) => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) void f.text().then((t) => a.importText(t)); } }))),
      toggle('Automatikus mentés tanévkezdéskor', a.autosave, (v) => a.setAutosave(v)), h('div', { class: 'acts' }, btn('Vissza a főmenübe', () => a.quit(), { kind: 'ghost' }))),
    sec('Mentett állások', a.saves.length ? a.saves.map((s) => h('div', { class: 'card', key: s.id }, h('h4', null, s.name, s.auto ? tag('automatikus') : null, s.linked ? tag('közös világ') : null, s.sandbox ? tag('homokozó') : null), h('small', null, `${s.inst} · ${s.who} · ${dt(s.day)} · ${num(s.size / 1048576, 1)} MB`), h('div', { class: 'acts' }, btn('Betöltés', () => void a.load(s.id), { small: true }), btn('Törlés', () => void a.remove(s.id), { small: true, kind: 'quiet' })))) : empty('Még nincs mentés.'))))];
}
export function settings(a: App): Child {
  const m = a.m!;
  return [head('Beállítások'), h('div', { class: 'pb', key: 'settings' }, grid(
    sec('Megjelenés', seg([['auto', 'rendszer szerint'], ['dark', 'sötét'], ['light', 'világos']], a.theme, (v) => a.setTheme(v as 'auto' | 'dark' | 'light'), 'Megjelenés')),
    sec('Játékmenet', slider('Eseménysűrűség', m.settings.events, 0.25, 3, 0.25, (v) => a.cmd({ k: 'events', v }, true), (v) => `${num(v, 2)}×`, { sub: 'mozgalmak, viták, váratlan helyzetek gyakorisága' }), a.me ? toggle('Az idő megáll, ha döntened kell', m.settings.pause, (on) => a.cmd({ k: 'pause', on }, true)) : null),
    sec('A világ', kv('Mag', m.seed), kv('Kezdőnap', dt(m.start)), kv('Mód', a.L ? 'összekapcsolva a politikai szimulációval' : 'önálló'), kv('Játékmód', m.sandbox ? 'homokozó' : 'szabályos játék', m.sandbox ? (m.parent ? `egy szabályos játékból nyílt ág · ${num(m.stats.sandbox ?? 0)} beavatkozás` : `${num(m.stats.sandbox ?? 0)} beavatkozás`) : 'homokozó-ág a Homokozó képernyőn nyitható'), kv('Nézőpont', m.mode === 'observer' ? (m.player ? 'megfigyelő (a karaktert a gép viszi)' : 'megfigyelő') : 'játékos karakterrel'), a.L ? kv('Politikai világ', a.L.gps.scenario, `${dt(a.L.gps.day)} · kiemelt ország: ${countryName(a.L.gps.focus)}`) : null, kv('Adatváltozat', m.dataVersion), kv('Szereplők', num(Object.keys(m.people).length)), kv('Intézmények', num(Object.keys(m.insts).length)),
      note('Azonos magból és azonos döntésekből mindig ugyanaz a világ lesz.'))))];
}
export { DOC };
