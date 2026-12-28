/**
 * Nemzetközi kapcsolatok felülete: az EU Tanácsa és a bővítés, szankciók, megállapodások, viták, csúcstalálkozók, válságok, vándorlás, krónika.
 * Minden tétel mellett látszik az eredete: „dokumentált” (a kezdőnapon érvényes, forrással ellenőrzött tény), „bizonytalan adat”
 * (dokumentált, de nem minden részlete volt megerősíthető) vagy „szimuláció” (a játék során jött létre).
 */
import type { App } from '../app/app.ts';
import type { Country, Dossier, IntlKind, Pact, Sanction } from '../world/types.ts';
import { type Child, h, type V } from './vdom.ts';
import { btn, empty, kv, note, num, pct, row, sec, seg, stat } from './kit.ts';
import { bars, CAT } from './charts.ts';
import { ROW } from '../world/data.ts';
import { relation } from '../world/diplomacy.ts';
import { fmtDate, ymd } from '../core/calendar.ts';
import { euList, isEU, names, tradeMult } from '../diplomacy/state.ts';
import { about, position, positions } from '../diplomacy/council.ts';
import { STEP } from '../diplomacy/enlarge.ts';
import { LVL, causeAlive } from '../diplomacy/sanctions.ts';
import { STAGE } from '../diplomacy/disputes.ts';
import { pactName } from '../diplomacy/trade.ts';
import { SUMMITS, SUMMIT_NAME, hostOf, type Summit } from '../diplomacy/summits.ts';
import { crisisName } from '../diplomacy/crises.ts';
import { awayShare, topFlows } from '../diplomacy/migration.ts';
import { FORMATS, SEED, dateDoc, hostDoc, presidencyDoc, rivalDoc } from '../diplomacy/seed.ts';

export const INTL_TABS: [string, string][] = [['eu', 'EU Tanács'], ['sanc', 'Szankciók'], ['pact', 'Megállapodások'], ['disp', 'Viták'], ['sum', 'Csúcsok'], ['cris', 'Válságok'], ['migr', 'Vándorlás'], ['log', 'Krónika']];
const hu = (c: string): string => (c === 'EU' ? 'Európai Unió' : ROW.get(c)?.hu ?? c);
const day = (d: number): string => fmtDate(d, 'hu', true);
/** Az adat eredetének jelölése. */
export const origin = (doc?: boolean, u?: boolean): V => (doc ? (u ? h('span', { class: 'orig real', title: 'Dokumentált kiinduló tény, de nem minden részletét sikerült forrásból megerősíteni.' }, 'bizonytalan adat') : h('span', { class: 'orig real', title: 'A kezdőnapon érvényes, forrással ellenőrzött tény.' }, 'dokumentált')) : h('span', { class: 'orig fict', title: 'A játék során, a szimulációban jött létre.' }, 'szimuláció'));
const KIND: Record<IntlKind, string> = { sanction: 'szankció', pact: 'megállapodás', dispute: 'vita', summit: 'csúcs', eu: 'EU', crisis: 'válság', migr: 'vándorlás', org: 'szervezet', coop: 'együttműködés', un: 'ENSZ' };
const RULE = { unan: 'egyhangúság', qmv: 'minősített többség' };
const WHY: Record<Sanction['why'], string> = { war: 'fegyveres támadás', coup: 'erőszakos hatalomváltás', dispute: 'elmérgesedett vita' };
const voteWord = (p: number): string => (p > 0.04 ? 'támogatja' : p > -0.08 ? 'tartózkodna' : 'ellenzi');
const up = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
const go = (a: App, c: string) => (): void => { a.ui.sel = c; a.go('world'); };
const cell = (a: App, c: string): V => (c === 'EU' || !a.w!.countries[c] ? h('span', null, hu(c)) : h('button', { type: 'button', class: 'lnk', onclick: go(a, c) }, hu(c)));

// ---------- EU Tanács ----------
function dossierCard(a: App, d: Dossier): V {
  const w = a.w!, M = euList(w).filter((c) => c.id !== d.on), p = positions(w, d, M), v = Object.entries(p), yes = v.filter((x) => x[1] > 0.04), no = v.filter((x) => x[1] <= -0.08).sort((x, y) => x[1] - y[1]), ab = v.length - yes.length - no.length, me = w.countries[w.focus];
  return h('div', { key: d.id, class: 'nw' }, h('b', null, up(d.title)), h('small', null, `${RULE[d.rule]} · ${d.summit ? 'az Európai Tanács dönt' : 'szavazás'}: ${d.summit ? 'a következő ülésen' : day(d.due)}${d.tries ? ` · ${d.tries + 1}. forduló` : ''}`), h('p', null, about(w, d)),
    h('p', null, `A tagállamok mostani álláspontja a modell szerint: ${yes.length} támogatja, ${ab} tartózkodna, ${no.length} ellenzi${no.length ? ` (${names(no.map((x) => x[0]), 5)})` : ''}.${isEU(me) && d.on !== w.focus ? ` ${hu(w.focus)} érdeke a képlet szerint: ${voteWord(position(w, me, d, M))}${d.you !== undefined ? `; a kormány döntése: ${d.you > 0 ? 'igen' : d.you < 0 ? 'nem' : 'tartózkodás'}` : ''}.` : ''}`));
}
function euTab(a: App): Child {
  const w = a.w!, I = w.intl!, M = euList(w), E = I.eu, me = w.countries[w.focus]; if (M.length < 6) return empty('Ebben a játszmában az Európai Unió (még) nem működő szervezet.');
  const pres = E.pres, cand = Object.entries(E.cand).sort((x, y) => y[1].st - x[1].st || y[1].prog - x[1].prog), votes = E.votes.slice(-14).reverse();
  return [h('div', { class: 'stats' }, stat('Tagállamok', String(M.length)), stat('Soros elnök', pres ? hu(pres) : '–', presidencyDoc(w.day) === pres ? 'dokumentált beosztás' : 'a modell körforgása'), stat('Pénzügyi keret', `${E.mff.from}–${E.mff.to}`, E.mff.done ? `elfogadva, a GNI ${num(E.mff.size, 2)}%-a` : `alku folyik (${E.mff.round + 1}. forduló)`), stat('Napirenden', String(E.dossiers.length), 'ügy')),
    isEU(me) ? null : note(`${hu(w.focus)} nem tagja az Uniónak: a Tanács döntéseit kívülről követed.`),
    sec('A Tanács napirendje', E.dossiers.length ? E.dossiers.map((d) => dossierCard(a, d)) : empty('Most nincs döntésre váró ügy.'), note('Minősített többséghez a tagállamok 55 százaléka kell, amelyek a népesség 65 százalékát képviselik; a blokkoló kisebbséghez legalább négy tagállam szükséges, a tartózkodás a nemek oldalát erősíti. Egyhangúságnál a tartózkodás nem akadálya a döntésnek. Az álláspontok a tagállamok gazdasági érdekéből, viszonyaiból és kormányuk külpolitikai irányából számolt értékek, nem valós kormányok nyilatkozatai.')),
    sec('Legutóbbi szavazások', votes.length ? votes.map((v, i) => h('div', { key: i, class: 'nw' }, h('b', null, up(v.title)), h('small', null, `${day(v.day)} · ${RULE[v.rule]} · igen ${v.yes}, nem ${v.no}, tartózkodott ${v.abst}`), h('p', null, v.ok ? `Elfogadva${v.deals?.length ? `; engedmény fejében tartózkodott: ${names(v.deals, 4)}` : ''}.` : `Elbukott${v.against.length ? `; ellenezte: ${names(v.against, 4)}` : ''}.`, v.you !== undefined ? ` ${hu(w.focus)} szavazata: ${v.you > 0 ? 'igen' : v.you < 0 ? 'nem' : 'tartózkodás'}.` : ''))) : empty('A játszma kezdete óta még nem volt szavazás.')),
    sec('Bővítés', cand.length ? cand.map(([id, x]) => kv(h('span', null, cell(a, id), ' ', origin(x.doc && x.st !== 3, x.u || !!SEED.norec?.[id])), x.st === 3 ? `tag ${ymd(x.since).y} óta` : x.st === 2 ? `tárgyal · ${pct(x.prog, 0)}` : STEP[x.st], x.join ? `aláírt szerződés, belépés: ${day(x.join)}` : x.st < 3 && (x.wait ?? 0) > w.day ? `a folyamat áll, legalább eddig: ${day(x.wait!)}` : x.st < 3 && SEED.norec?.[id] ? 'öt tagállam nem ismeri el' : undefined)) : empty('Nincs folyamatban csatlakozási ügy.'), note('A bővítés minden lépcsőjéhez egyhangú tanácsi döntés kell. A kezdőnapi állapot dokumentált; ami azóta történt, az a szimuláció eredménye.')),
    sec('Együttműködési formátumok', FORMATS.map((f) => { const g = I.groups[f.id]; return kv(f.hu, g ? `${num(g.act * 100, 0)} · ${g.on ? 'összehangoltan lép fel' : 'laza egyeztetés'}` : '–', names(f.m.filter((x) => w.countries[x]), 7)); }), note('A formátumok tagsága dokumentált; az összetartás a tagok egymás közti viszonyából és kormányaik irányának hasonlóságából számolt érték, 0-tól 100-ig.'))];
}

// ---------- szankciók ----------
function sancTab(a: App): Child {
  const w = a.w!, I = w.intl!, act = I.sanctions.filter((s) => !s.ended).sort((x, y) => y.lvl - x.lvl || x.since - y.since), old = I.sanctions.filter((s) => s.ended && s.ended >= w.start).slice(-12).reverse();
  const line = (s: Sanction): V => h('div', { key: s.id, class: 'nw' }, h('b', null, cell(a, s.by), ' → ', cell(a, s.on), `: ${LVL[s.lvl]} szankciók `, origin(s.doc, s.u)), h('small', null, `${WHY[s.why]}${s.ref ? ` (${hu(s.ref)})` : ''}${causeAlive(w, s) ? '' : ' – az ok megszűnt'} · ${day(s.since)} óta${s.hold ? '' : ` · felülvizsgálat: ${day(s.review)}`}${s.exempt?.length ? ` · mentességet kapott: ${names(s.exempt, 4)}` : ''}`));
  return [h('div', { class: 'stats' }, stat('Érvényben', String(act.length), 'szankciós rendszer'), stat('Uniós rendszer', String(act.filter((s) => s.by === 'EU').length)), stat('Megszűnt a játszma alatt', String(I.sanctions.filter((s) => s.ended && s.ended >= w.start).length))),
    sec('Érvényben lévő rendszerek', act.length ? act.map(line) : empty('Most nincs érvényben szankciós rendszer.'), note('A szintek (célzott, ágazati, átfogó) a modell besorolásai, nem jogi kategóriák. Az uniós rendszerhez és a meghosszabbításához egyhangúság kell: egyetlen tagállam nemje elég ahhoz, hogy lejárjon. A dokumentált rendszerek gazdasági hatását a kiinduló kereskedelmi adatok már tartalmazzák; a játékban csak a változás (szigorítás, enyhítés, megszűnés) hat.')),
    old.length ? sec('Megszűnt rendszerek', old.map((s) => kv(`${hu(s.by)} → ${hu(s.on)}`, day(s.ended!), WHY[s.why]))) : null];
}

// ---------- megállapodások ----------
function pactTab(a: App): Child {
  const w = a.w!, I = w.intl!, f = I.pacts.filter((p) => p.kind === 'fta'), by = (st: Pact['st']) => f.filter((p) => p.st === st);
  const talks = by('talks'), signed = by('signed'), force = by('force').sort((x, y) => (y.force ?? y.day) - (x.force ?? x.day)), failed = by('failed').filter((p) => p.day >= w.start).slice(-8).reverse(), coop = I.pacts.filter((p) => p.kind === 'coop').slice(-14).reverse();
  return [h('div', { class: 'stats' }, stat('Hatályos szabadkereskedelmi megállapodás', String(force.length)), stat('Aláírt, megerősítésre vár', String(signed.length)), stat('Tárgyalás alatt', String(talks.length)), stat('Együttműködési megállapodás', String(I.pacts.filter((p) => p.kind === 'coop').length), 'a játszma alatt')),
    sec('Tárgyalás alatt', talks.length ? talks.map((p) => h('div', { key: p.id }, row(h('span', null, pactName(p), ' ', origin(p.doc, p.u)), p.prog, pct(p.prog, 0)))) : empty('Most nincs folyamatban szabadkereskedelmi tárgyalás.')),
    signed.length ? sec('Aláírt, még nem hatályos', signed.map((p) => kv(h('span', null, pactName(p), ' ', origin(p.doc, p.u)), p.force ? `várható hatálybalépés: ${day(p.force)}` : 'a Tanács döntésére vár'))) : null,
    sec('Hatályos megállapodások', force.length ? force.slice(0, 40).map((p) => kv(h('span', null, pactName(p), ' ', origin(p.doc, p.u)), String(ymd(p.force ?? p.day).y))) : empty('Nincs betöltött megállapodás.'), note('A dokumentált megállapodások hatását a kiinduló kereskedelmi adatok már tartalmazzák. A játékban hatályba lépő megállapodás a felek egymás közti kereskedelmét a modell feltevése szerint nyolc év alatt mintegy 20 százalékkal bővíti. Uniós tagállam önállóan nem köt kereskedelmi megállapodást: az Unió tárgyal, a Tanács minősített többséggel dönt.')),
    failed.length ? sec('Megszakadt folyamatok', failed.map((p) => kv(pactName(p), day(p.day)))) : null,
    sec('Együttműködési megállapodások', coop.length ? coop.map((p) => kv(`${hu(p.a)} – ${hu(p.b)}`, p.topic ?? '', day(p.day))) : empty('A játszma alatt még nem született ilyen megállapodás.'))];
}

// ---------- viták ----------
function dispTab(a: App): Child {
  const w = a.w!, I = w.intl!, open = I.disputes.filter((d) => !d.over).sort((x, y) => y.st - x.st || x.day - y.day), done = I.disputes.filter((d) => d.over).slice(-12).reverse(), mine = (d: { a: string; b: string }): boolean => d.a === w.focus || d.b === w.focus;
  return [h('div', { class: 'stats' }, stat('Nyitott vita', String(open.length)), stat('Gazdasági ellenlépésekig jutott', String(open.filter((d) => d.st >= 3).length)), stat('Kereskedelmi háború', String(I.crises.filter((c) => c.kind === 'tradewar' && !c.end).length))),
    sec('Nyitott viták', open.length ? open.map((d) => h('div', { key: d.id, class: 'nw' }, h('b', null, cell(a, d.a), ' – ', cell(a, d.b), mine(d) ? ' ★' : '', ' ', origin()), h('small', null, `${STAGE[d.st]} · ${day(d.day)} óta`), h('p', null, `A vita tárgya ${d.what}.`))) : empty('Most nincs nyílt diplomáciai vita.'), note('A vita oka a két ország helyzetéből adódik: nagy kétoldalú kereskedelem magas munkanélküliség mellett, energiafüggés drága energia idején, nagy vándorlási áramlás, rossz viszony feszült világhelyzetben, ingatag szomszéd. A véletlen csak azt dönti el, hogy a meglévő súrlódásból mikor lesz nyílt vita. A harmadik fokozat a kétoldalú kereskedelmet is visszafogja. A csillag a saját országod vitáját jelöli: ezekről a kormány dönt.')),
    done.length ? sec('Lezárult viták', done.map((d) => h('div', { key: d.id, class: 'nw' }, h('b', null, `${hu(d.a)} – ${hu(d.b)} `, origin()), h('small', null, `${day(d.day)} – ${day(d.over!)} · ${d.topic}`), h('p', null, d.how ?? '')))) : null];
}

// ---------- csúcsok ----------
function sumTab(a: App): Child {
  const w = a.w!, I = w.intl!, next = SUMMITS.map((f) => [f, I.next[f]] as [Summit, number | undefined]).filter((x): x is [Summit, number] => x[1] !== undefined).sort((x, y) => x[1] - y[1]), extra = SUMMITS.filter((f) => I.next[f + '!'] !== undefined);
  const src = (f: Summit, d: number): string => { const y = ymd(d).y, hd = !!hostDoc(f, y) || f === 'EUCO' || f === 'UNGA', dd = dateDoc(f, y) !== undefined; return `${hd && dd ? 'dokumentált házigazda és időpont' : hd ? 'dokumentált házigazda; az időpont a szokásos időszak' : 'a modell feltevése (körforgás, szokásos időszak)'}${SEED.unsureDates?.includes(`${f}:${y}`) ? ' · bizonytalan adat' : ''}`; };
  return [sec('Következő ülések', extra.map((f) => h('div', { key: f + '!', class: 'nw' }, h('b', null, `Rendkívüli ${SUMMIT_NAME[f]}`), h('small', null, `${day(I.next[f + '!'])} · a világ állapota hívta össze`))), next.map(([f, d]) => { const hst = hostOf(w, f, ymd(d).y); return h('div', { key: f, class: 'nw' }, h('b', null, SUMMIT_NAME[f]), h('small', null, `${day(d)} · ${hst ? `házigazda: ${hu(hst)}` : 'házigazda nincs kijelölve'}`), h('p', null, up(src(f, d)) + '.')); }), note('A rendes ülések ismert házigazdái és időpontjai dokumentált adatok; ahol nincs adat, ott a házigazda a tagok körforgásából, az időpont az ülés szokásos időszakából adódik. Rendkívüli ülést a világ állapota hív össze. A napirend és az egység mértéke a futó háborúkból, válságokból és a résztvevők viszonyából következik; az összefoglalók országokról és szervezetekről szólnak, vezetők nevében semmit nem állítanak.')),
    sec('Megtartott ülések', I.summits.length ? I.summits.slice(-16).reverse().map((s, i) => h('div', { key: i, class: 'nw' }, h('b', null, `${s.extra ? 'Rendkívüli ' : ''}${SUMMIT_NAME[s.f as Summit] ?? s.f}${s.host && s.f !== 'EUCO' && s.f !== 'UNGA' ? ` (${hu(s.host)})` : ''} `, origin()), h('small', null, day(s.day)), h('p', null, s.text))) : empty('A játszma kezdete óta még nem volt csúcstalálkozó.'))];
}

// ---------- válságok ----------
export function crisisList(a: App): Child {
  const w = a.w!, I = w.intl; if (!I) return null; const act = I.crises.filter((c) => !c.end);
  return act.length ? act.map((c) => kv(h('span', null, crisisName(c), ' ', origin()), `${day(c.day)} óta`)) : empty('Most nincs folyamatban lévő nemzetközi gazdasági válság.');
}
function crisTab(a: App): Child {
  const w = a.w!, I = w.intl!, G = w.global, old = I.crises.filter((c) => c.end && c.end >= w.start).slice(-14).reverse();
  return [h('div', { class: 'stats' }, stat('A világgazdaság növekedése', pct(I.m.gw), 'GDP-vel súlyozva'), stat('Energiaár', `${G.energy >= 0 ? '+' : '−'}${num(Math.abs(G.energy) * 100, 0)}%`, 'a szokásos szinthez képest'), stat('Világkereskedelem', num(G.trade * 100, 1), 'a kezdet = 100'), stat('Nemzetközi feszültség', num(G.tension * 100, 0), 'pont a százból')),
    sec('Folyamatban lévő válságok', crisisList(a)),
    old.length ? sec('Lezárult válságok', old.map((c) => kv(h('span', null, crisisName(c), ' ', origin()), `${day(c.day)} – ${day(c.end!)}`))) : null,
    note('Adósságválság akkor indul, amikor egy ország átütemezi az adósságát; a válság a kereskedelmi partnereket a kereslet kiesésén, a sérülékeny (eladósodott, drágán finanszírozott) országokat a kockázati felár emelkedésén át éri el. Világgazdasági visszaesést a modell akkor állapít meg, ha a világ növekedése három hónapig a szokásos sáv alsó széle alatt marad; energiaár-válságot, ha az ár tartósan a szokásos szint másfél-kétszerese. Kereskedelmi háború két nagy gazdaság elmérgesedett vitájából lesz.')];
}

// ---------- vándorlás ----------
function migrTab(a: App): Child {
  const w = a.w!, I = w.intl!, fl = topFlows(w, 14), tot = Object.values(I.flow).reduce((s, x) => s + x, 0), net = Object.entries(I.migr).filter(([id]) => w.countries[id]).sort((x, y) => x[1] - y[1]), out = net.filter((x) => x[1] < -0.0005).slice(0, 8), inn = net.filter((x) => x[1] > 0.0005).reverse().slice(0, 8);
  let inMe = 0, outMe = 0; for (const k in I.flow) { const [o, d] = k.split('>'); if (d === w.focus) inMe += I.flow[k]; if (o === w.focus) outMe += I.flow[k]; }
  const max = Math.max(0.001, ...out.map((x) => -x[1]), ...inn.map((x) => x[1]));
  return [h('div', { class: 'stats' }, stat('Válság miatti vándorlás a világban', `${num(tot / 1000, 2)} M fő`, 'az elmúlt évben'), stat(`Érkezők: ${hu(w.focus)}`, `${num(inMe, 0)} ezer fő`, 'az elmúlt évben'), stat(`Távozók: ${hu(w.focus)}`, `${num(outMe, 0)} ezer fő`, 'az elmúlt évben')),
    sec('A legnagyobb áramlások az elmúlt évben', note('A játszma válságaiból számolt áramlások ', origin()), fl.length ? fl.map((x) => kv(h('span', null, cell(a, x.from), ' → ', cell(a, x.to)), `${num(x.k, 0)} ezer fő`)) : empty('Az elmúlt évben nem volt jelentős, válság miatti vándorlás.')),
    out.length ? sec('Ahonnan a legtöbben távoznak (a népesség arányában, évente)', bars(out.map(([id, v]) => ({ name: hu(id), color: CAT[1], v: -v, val: `${num(-v * 1000, 1)}‰`, sub: awayShare(w, w.countries[id]) > 0.005 ? `külföldön: ${pct(awayShare(w, w.countries[id]), 0)}` : undefined, on: go(a, id) })), max)) : null,
    inn.length ? sec('Ahová a legtöbben érkeznek (a népesség arányában, évente)', bars(inn.map(([id, v]) => ({ name: hu(id), color: CAT[0], v, val: `${num(v * 1000, 1)}‰`, on: go(a, id) })), max)) : null,
    note('A modell itt csak a válságok (háború, az állam összeomlása, erőszakos hatalomváltás, mély visszaesés, tartós munkanélküliség, adósságválság) miatti vándorlást és az uniós csatlakozás utáni munkavállalást követi; a szokásos, lassú vándorlás a népesedési modell része. A célországokat a közelség, a jövedelemkülönbség, a méret és a kétoldalú viszony súlyozza; egy ország évente legfeljebb a népessége 1 százalékának megfelelő érkezőt fogad be, és a hazatérők üteme is legfeljebb ennyi (a modell feltevése). Az áramlás megmarad: amennyien elmennek, annyian érkeznek meg, és a népesség mindkét oldalon változik.')];
}

// ---------- krónika ----------
function logTab(a: App): Child {
  const w = a.w!, I = w.intl!, k = a.v<string>('intl.k', 'all'), l = I.log.filter((x) => k === 'all' || x.k === k || (k === 'pact' && x.k === 'coop')).slice(-90).reverse();
  return [seg([['all', 'Minden'], ['eu', 'EU'], ['sanction', 'Szankciók'], ['dispute', 'Viták'], ['pact', 'Megállapodások'], ['summit', 'Csúcsok'], ['crisis', 'Válságok'], ['migr', 'Vándorlás']], k, (x) => a.set('intl.k', x), 'Szűrés'), h('div', { style: 'height:10px' }),
    l.length ? h('div', { class: 'list' }, l.map((x, i) => h('div', { key: i, class: 'li' }, h('span', { class: 'e', style: 'width:92px' }, day(x.day)), h('span', { class: 'm' }, h('b', null, x.text), h('small', null, KIND[x.k], x.c?.length ? ` · ${names(x.c, 3)}` : '')), origin()))) : empty('Még nincs bejegyzés.'),
    note('A krónika a játszma kezdete óta történt nemzetközi eseményeket sorolja fel: mindegyik a szimuláció eredménye. A kezdőnapon már érvényes, dokumentált tételek a Szankciók, a Megállapodások és az EU Tanács fülön láthatók, „dokumentált” jelöléssel.')];
}

export function intlTab(a: App, tab: string): Child {
  const w = a.w!; if (!w.intl) return empty('A nemzetközi kapcsolatok állapota a következő hónap elején jön létre (régebbi mentés).');
  return tab === 'eu' ? euTab(a) : tab === 'sanc' ? sancTab(a) : tab === 'pact' ? pactTab(a) : tab === 'disp' ? dispTab(a) : tab === 'sum' ? sumTab(a) : tab === 'cris' ? crisTab(a) : tab === 'migr' ? migrTab(a) : logTab(a);
}

/** Egy ország nemzetközi helyzete az országlapon: szankciók, viták, megállapodások, csatlakozási folyamat, kereskedelmi szint. */
export function countryIntl(a: App, c: string): Child {
  const w = a.w!, I = w.intl, C: Country | undefined = w.countries[c]; if (!I || !C) return null; const me = c === w.focus, out: Child[] = [];
  const cand = I.eu.cand[c]; if (cand && cand.st < 3) out.push(kv('Uniós csatlakozás', h('span', null, cand.st === 2 ? `tárgyal (${pct(cand.prog, 0)})` : STEP[cand.st], ' ', origin(cand.doc, cand.u || !!SEED.norec?.[c])), cand.join ? `belépés: ${day(cand.join)}` : (cand.wait ?? 0) > w.day ? 'a folyamat áll' : undefined));
  for (const s of I.sanctions) if (!s.ended && (s.on === c || s.by === c)) out.push(kv(s.on === c ? `Szankció alatt (${hu(s.by)})` : `Szankciót tart fenn (${hu(s.on)})`, h('span', null, LVL[s.lvl], ' ', origin(s.doc, s.u)), `${day(s.since)} óta`));
  if (isEU(C)) { const n = I.sanctions.filter((s) => !s.ended && s.by === 'EU').length; if (n) out.push(kv('Uniós szankciós rendszerek részese', String(n))); }
  for (const d of I.disputes) if (!d.over && (d.a === c || d.b === c)) out.push(kv(`Vita: ${hu(d.a === c ? d.b : d.a)}`, STAGE[d.st], d.what));
  for (const x of I.crises) if (!x.end && (x.c === c || x.b === c)) out.push(kv('Válság', crisisName(x), `${day(x.day)} óta`));
  const mg = I.migr[c]; if (mg && Math.abs(mg) > 0.0005) out.push(kv('Válság miatti vándorlás', `${mg > 0 ? '+' : '−'}${num(Math.abs(mg) * 1000, 1)}‰ évente`, mg > 0 ? 'érkezők' : 'távozók'));
  if (!me) { const m = tradeMult(w, w.focus, c); if (Math.abs(m - 1) > 0.02) out.push(kv('Kétoldalú kereskedelem a kiinduló szinthez képest', pct(m, 0))); const rv = rivalDoc(w.focus, c); if (rv) out.push(kv('Tartós szembenállás', h('span', null, rv, ' ', origin(true, true)))); }
  void relation;
  return out.length ? sec('Nemzetközi helyzet', out, btn('Részletek a Diplomácia oldalon', () => a.go('dipl'), { small: true, kind: 'quiet' })) : null;
}
