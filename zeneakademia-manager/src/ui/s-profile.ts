/**
 * A szakmai (művészeti és pedagógiai) profil megjelenítése a személyi adatlapon. Három, egymástól elválasztott réteg:
 * dokumentált megnyilvánulások (idézet, szövegkörnyezet, forrás), modellbecslés (számított érték indoklással), és a szimulációban elmozdult állapot.
 */
import { box, dimRow, empty, grid, h, kv, note, pts, tag, type Child, type V } from './kit.ts';
import { who } from './view.ts';
import type { App } from './app.ts';
import { srcLine } from './s-research.ts';
import { profileOf, type RFact, type RInst, type RProfile, type RStatement } from '../data/research.ts';
import { AD, ADIM, ADIMS, DRIFT_MAX, TOPIC_HU, apOf, type ADim, type Topic } from '../sim/adims.ts';
import { fmtDelta } from '../sim/dims.ts';
import { simShift, viewOf } from '../sim/prof.ts';
import type { P } from '../sim/types.ts';

const GROUPS: [string, 'ped' | 'genre'][] = [['Pedagógiai és előadói felfogás', 'ped'], ['Műfajok, közönség, a klasszikus zene helye', 'genre']];
const dimsOf = (g: 'ped' | 'genre'): ADim[] => ADIMS.filter((d) => ADIM[d].group === g);
const dirText = (d: ADim, s: number): string => `${s > 0 ? ADIM[d].hi : ADIM[d].lo} felé${Math.abs(s) > 1 ? ', erősen' : ''}`;
/** Egy megnyilvánulás lenyitható sora: fajta, dátum, magyar összefoglaló; lenyitva az idézet, a szövegkörnyezet, a besorolás és a forrás. */
function statement(I: RInst, f: RStatement, k: number): V {
  const D = Object.entries(f.dims) as [ADim, number][];
  return h('div', { key: k, class: 'rf' }, h('p', null, tag(f.type, f.type === 'harmadik fél' ? '' : 'doc'), f.date ? ` ${f.date} · ` : ' ', f.hu),
    h('p', { class: 'note' }, h('b', null, 'Szövegkörnyezet: '), f.ctx), D.length ? h('p', { class: 'note' }, h('b', null, 'A modell így olvassa: '), D.map(([d, s]) => `${ADIM[d].name.toLowerCase()} – ${dirText(d, s)}`).join('; '), '.') : h('p', { class: 'note' }, 'Háttéradat: a modell egyik dimenzióhoz sem rendeli.'),
    srcLine(I, f as unknown as RFact));
}
/** Valós személy dokumentált megnyilvánulásai (null, ha nincs profilja). */
export function profileDoc(p: P): Child {
  const x = profileOf(p.q); if (!x) return null; const { I, p: pr } = x;
  return box('doc', 'Dokumentált szakmai megnyilvánulások', h('p', { class: 'note' }, `${pr.st.length} nyilvános megnyilvánulás (interjú, saját írás, mesterkurzus, hivatalos életrajz, dokumentált gyakorlat), szó szerinti idézettel az eredeti nyelven. Az idézet, a forrás és az ellenőrzöttség a sorok alatt nyitható meg; a magyar szöveg tartalmi összefoglaló, nem fordítás.`),
    pr.values.length ? [h('p', null, h('b', null, 'Nyilvánosan megfogalmazott oktatási értékrend')), h('ul', null, pr.values.map((v, k) => h('li', { key: k }, v.text, ' ', h('small', null, `(${v.st.join(', ')})`))))] : null,
    pr.st.map((f, k) => statement(I, f, k)),
    pr.gaps.length ? [h('p', null, h('b', null, 'Amit a kutatás nem talált')), h('ul', null, pr.gaps.map((g, k) => h('li', { key: k }, g)))] : null);
}
function docDims(pr: RProfile, p: P): Child {
  const ap = apOf(p), sh = simShift(p), unknown = ADIMS.filter((d) => !pr.dims[d]);
  return [GROUPS.map(([title, g]) => { const L = dimsOf(g).filter((d) => pr.dims[d]); return L.length ? [h('p', null, h('b', null, title)), L.map((d) => { const x = pr.dims[d], cur = ap?.[AD[d]], moved = sh?.[AD[d]] ?? 0;
    return h('div', { key: d }, dimRow(ADIM[d].name, ADIM[d].lo, ADIM[d].hi, x.v, { ref: cur != null && Math.abs(moved) >= 0.005 ? cur : undefined, val: `${pts(x.v)} · ${x.grade}` }),
      h('p', { class: 'note' }, h('b', null, 'Indoklás: '), x.why, ` Alap: ${x.n} megnyilvánulás (${x.st.join(', ')}), ebből ${x.own} saját; ${x.srcs} független kiadó.`, x.only ? ` A megnyilvánulások csak erről szólnak: ${x.only.map((t) => TOPIC_HU[t as Topic]).join('; ')}; a játék más műfaji kérdésben nem használja.` : null, x.solid ? null : [' ', tag('gyenge alap', '', 'Egyetlen, nem saját szavú megnyilvánulás: az érték tájékoztató, a játék döntésben nem használja.'), ' Egyetlen, nem saját szavú adat: a játékban a szereplő ebben a dimenzióban ismeretlen álláspontúnak számít.'],
        cur != null && Math.abs(moved) >= 0.005 ? [' ', tag('szimulált elmozdulás', 'sim', 'A játék eseményeinek következménye; a valós személy dokumentált álláspontja nem változott.'), ` a játékban most ${pts(cur)} (${fmtDelta(moved)}).`] : null)); })] : null; }),
    unknown.length ? h('p', { class: 'note' }, h('b', null, 'Ismeretlen (nincs dokumentált megnyilvánulás): '), unknown.map((d) => ADIM[d].name.toLowerCase()).join('; '), '. Az ismeretlen nem semleges és nem elutasító: ezekben a kérdésekben a szereplő a játékban sem foglal állást.') : null];
}
const TOPICS: Topic[] = ['pop', 'film', 'cross', 'jazz', 'early'];
function topics(p: P): Child {
  return h('p', { class: 'note' }, h('b', null, 'Műfaji kérdésekben: '), TOPICS.map((t) => { const v = viewOf(p, t); return `${TOPIC_HU[t]} – ${v == null ? 'nincs ismert álláspontja (nem szavaz)' : v > 0.62 ? 'támogató' : v < 0.4 ? 'elutasító' : 'mérsékelt'}`; }).join('; '), '.');
}
/** A profil modellértékei: valós személynél a megnyilvánulásokból számolt becslés indoklással, generált szereplőnél a generált értékek. */
export function profileModel(p: P): Child {
  const x = profileOf(p.q), ap = apOf(p);
  if (p.q && !x) return p.t ? h('p', { class: 'note' }, h('b', null, 'Szakmai profil: '), 'a kutatás nem dolgozta fel ennek a személynek a nyilvános megnyilvánulásait, ezért a profilja ismeretlen. A műfaji kérdésekben (populáris zene, filmzene, műfajközi projektek) nem szavaz, a többi kérdésben a tanszéke vonalát követi.') : null;
  if (x) return [h('p', null, h('b', null, 'Szakmai profil: modellbecslés a dokumentált megnyilvánulásokból')),
    h('p', { class: 'note' }, `A számítás szabálya rögzített: saját megnyilvánulás súlya 1, dokumentált gyakorlaté 0,5; egy forrásra támaszkodva az érték a középtől legfeljebb 20, két független forrásnál 30, három vagy többnél 40 ponttal térhet el. Döntésben a játék csak azt a dimenziót használja, amelyet legalább egy saját megszólalás vagy két megnyilvánulás támaszt alá. A becslés a nyilvános megnyilvánulásokat összegzi, nem a személy önjellemzése és nem értékítélet. A játék során az érték legfeljebb ${Math.round(DRIFT_MAX * 100)} ponttal mozdulhat el; az elmozdulás szimulált.`),
    docDims(x.p, p), topics(p)];
  if (!ap) return null;
  return [h('p', null, h('b', null, 'Szakmai profil (generált)')), GROUPS.map(([title, g]) => [h('p', { class: 'note' }, title), dimsOf(g).map((d) => { const v = ap[AD[d]]; return v == null ? null : dimRow(ADIM[d].name, ADIM[d].lo, ADIM[d].hi, v); })]), topics(p)];
}
/** A szimulációban elmozdult értékek rövid sora a „A szimulációban” dobozba. */
export function profileSim(p: P): Child {
  const sh = simShift(p), ap = apOf(p); if (!sh || !ap) return null; const L = ADIMS.filter((d) => Math.abs(sh[AD[d]] ?? 0) >= 0.005); if (!L.length) return null;
  return kv('Szakmai profil a szimulációban', L.map((d) => `${ADIM[d].name.toLowerCase()} ${fmtDelta(sh[AD[d]]!)}`).join(', '), 'szimulált elmozdulás a dokumentált becsléshez képest; a valós személy véleménye ettől nem változott');
}

/** Az archívum „Szakmai profilok” füle: az intézményhez kutatott személyek dokumentált megnyilvánulásai és a belőlük számolt modellbecslés – akkor is, ha az illető a kezdőévben nem tanít itt. */
export function profilesTab(a: App, I: RInst, byQ: Map<string, string>): Child {
  const L = I.profiles ?? []; if (!L.length) return empty('Ehhez az intézményhez még nem készült szakmai profil. A profil nélküli valós oktató álláspontja ismeretlen: műfaji kérdésekben nem szavaz, a többiben a tanszéke vonalát követi.');
  return [note('Három, egymástól elválasztott réteg: a dokumentált megnyilvánulás (szó szerinti idézet, szövegkörnyezet, forrás), a belőle rögzített szabállyal számolt modellbecslés, és – a személy adatlapján – a szimulációban elmozdult érték. Amiről nincs dokumentált megnyilvánulás, az ismeretlen: nem semleges és nem elutasító.'),
    grid(L.map((pr, k) => { const id = byQ.get(pr.pid) ?? (pr.alias ?? []).map((q) => byQ.get(q)).find(Boolean), known = ADIMS.filter((d) => pr.dims[d]), unknown = ADIMS.filter((d) => !pr.dims[d]);
      return h('section', { class: 'sec', key: k }, h('h3', null, id ? who(a, id) : pr.name), box('mod', 'Modellbecslés a megnyilvánulásokból', known.length ? known.map((d) => dimRow(ADIM[d].name, ADIM[d].lo, ADIM[d].hi, pr.dims[d].v, { val: `${pts(pr.dims[d].v)} · ${pr.dims[d].grade}${pr.dims[d].solid ? '' : ' · gyenge alap'}`, hint: pr.dims[d].why })) : h('p', null, 'A megnyilvánulások egyik dimenzióhoz sem adnak elég alapot.'),
          unknown.length ? h('p', { class: 'note' }, h('b', null, 'Ismeretlen: '), unknown.map((d) => ADIM[d].name.toLowerCase()).join('; '), '.') : null, known.some((d) => !pr.dims[d].solid) ? h('p', { class: 'note' }, 'Gyenge alap: egyetlen, nem saját szavú megnyilvánulás. Az ilyen értéket a játék döntésben nem használja.') : null, h('p', { class: 'note' }, id ? 'Az indoklás dimenziónként a személy adatlapján olvasható.' : 'Ebben a kezdőévben a személy nem szerepel a világban; az indoklás a sávok fölé állva olvasható.')),
        h('details', { class: 'src' }, h('summary', null, tag(`${pr.st.length} megnyilvánulás`, 'doc'), ' idézettel, szövegkörnyezettel és forrással'), pr.values.length ? h('ul', null, pr.values.map((v, j) => h('li', { key: j }, v.text, ' ', h('small', null, `(${v.st.join(', ')})`)))) : null, pr.st.map((f, j) => statement(I, f, j)),
          pr.gaps.length ? [h('p', null, h('b', null, 'Amit a kutatás nem talált')), h('ul', null, pr.gaps.map((g, j) => h('li', { key: j }, g)))] : null)); }))];
}
