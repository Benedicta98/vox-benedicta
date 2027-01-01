/** Helyi politikai pálya és önkormányzati kormányzás a felületen. Minden itt látható költségvetési és elégedettségi adat modellszámítás, nem a települések valós adata. */
import type { App } from '../app/app.ts';
import { type Child, h, type V } from './vdom.ts';
import { btn, dot, empty, field, kv, meter, note, num, pct, row, sec, select, slider, stat, toggle } from './kit.ts';
import { spark } from './charts.ts';
import { fmtDate, ymd } from '../core/calendar.ts';
import { actor, party } from '../game/context.ts';
import { ROWS, fullName } from '../local/data.ts';
import { localElectionDay } from '../local/rules.ts';
import { AREAS, FINANCE_HU, NQ, PROJECT, PROJECTS, TAX_MAX, budgetOf, financeChance, govOf, grade, keyOf, projectBlock, type Finance } from '../local/gov.ts';
import { LOCAL_ACTIONS, OFFICE_HU, blocLabel, collects, councilSupport, eventDef, ledKey, recommendations, wardRecommendations } from '../local/career.ts';
import type { LocalCareer, TownGov, World } from '../world/types.ts';
import { leadChance, natRole } from '../career/national.ts';
import { ladderPanel, mpPanel, offerCard, postPanel, seatPanel } from './s-path.ts';
import { byPanel, campPanel, townLife } from './s-town.ts';

const md = (v: number): string => `${num(v, v < 10 ? 2 : 1)} milliárd Ft`;
const relWord = (v: number): string => (v > 0.3 ? 'jó' : v > 0.08 ? 'kedvező' : v > -0.08 ? 'semleges' : v > -0.3 ? 'hűvös' : 'feszült');
const satWord = (v: number): string => (v >= 62 ? 'elégedettek' : v >= 54 ? 'inkább elégedettek' : v >= 46 ? 'megosztottak' : v >= 38 ? 'inkább elégedetlenek' : 'elégedetlenek');
const nextLocal = (day: number): number => { for (let y = ymd(day).y; ; y++) { const d = localElectionDay(y); if (d !== null && d > day) return d; } };
/** névelő a sorszám elé: az 1., az 5., a 2. */
export const art = (n: number): string => (n === 1 || n === 5 || (n >= 50 && n < 60) ? 'az' : 'a');
const COLORS = ['#c94f3d', '#d98324', '#c9a227', '#6f9140', '#2f8f6b', '#2f9fb0', '#3f78c9', '#7a63c7', '#b2559b', '#8c6a4f'];

/** A hivatal megnevezése a pálya fejlécében. */
export const localRole = (w: World, lc: LocalCareer): string => { const p = w.player, r = p && !p.party ? natRole(p) : null, town = lc.office === 'capital' ? 'Budapest' : fullName(ROWS[lc.town]); return p?.party && !lc.office ? town : `${r && !lc.office ? r : OFFICE_HU[lc.office]}, ${town}`; };

/** Egy település (vagy -1: a főváros) költségvetése, feladatai, beruházásai és helyi eseményei. Ha a játékos vezeti, a döntések itt hozhatók meg. */
export function govPanel(a: App, i: number): Child { return [govOf(a.w!.local, i) ? govDetail(a, i) : null, townLife(a, i)]; }
function govDetail(a: App, i: number): Child {
  const w = a.w!, st = w.local, g = govOf(st, i);
  if (!g) return null;
  const key = keyOf(i), b = budgetOf(w, key, g), mine = ledKey(w) === key, year = ymd(w.day).y, sup = mine ? councilSupport(w, i) : 0;
  return [
    sec('Költségvetés és helyi ügyek (szimuláció)', note('Modellszámítás, nem a település valós költségvetése: a játék a lakosságszámból, a településtípusból és a vármegye gazdasági mutatójából számol. A szabályok valósak: az iparűzési adó kulcsa legfeljebb 2 százalék, a működési költségvetés nem lehet hiányos, a hitelfelvételhez a Kormány hozzájárulása kell.'),
      h('div', { class: 'stats' }, stat('Éves költségvetés', `${num(b.revenue, b.revenue < 10 ? 2 : 1)} md Ft`, `${year}. évi modell`), stat('Adósság', `${num(b.debt, b.debt < 10 ? 2 : 1)} md Ft`, `az éves költségvetés ${pct(g.debt, 0)}-a`), stat('Lakossági elégedettség', `${num(g.sat)} pont`, h('span', null, satWord(g.sat), ' ', g.hist.length > 1 ? spark([...g.hist, g.sat]) : null))),
      kv('Állami feladatfinanszírozás', md(b.transfer), g.cut ? 'idén csökkentett összeg' : undefined), kv('Helyi iparűzési adó', md(b.business), `a kulcs ${num(g.tax, 1)}%`), kv('Lakossági helyi adók', md(b.resident), `a lehetséges szint ${pct(g.res, 0)}-a`), kv('Egyéb saját bevétel', md(b.other)),
      kv('Adósságszolgálat', md(b.service)), b.ownShare > 0 ? kv('Futó beruházások saját forrása', md(b.ownShare)) : null, kv('Működésre és fejlesztésre marad', md(b.spendable))),
    sec('Feladatok állapota', AREAS.slice(0, NQ).map((d, k) => h('div', { key: d.id, title: d.hint }, row(d.name, g.q[k], `${grade(g.q[k])} · ${md(b.areas[k])}`))), kv(AREAS[NQ].name, md(b.areas[NQ]), `a keret ${pct(g.spend[NQ], 0)}-a`),
      kv('Helyi gazdaság', `${num(g.biz * 100)} pont`, '100 = a település kiinduló szintje'), kv('Viszony a kormánnyal', relWord(g.rel), 'az állami forrásokon, a pályázatokon és a hitelengedélyen múlik'),
      note('Az állapotmutatók lassan követik a ráfordítást: az infrastruktúra évek alatt javul vagy romlik, a településüzemeltetés hónapok alatt.')),
    sec('Beruházások', g.proj.length ? g.proj.map((p) => kv(PROJECT.get(p.id)?.name ?? p.id, `még ${p.left} hónap`, FINANCE_HU[p.fin])) : empty('Most nincs futó beruházás.'),
      Object.keys(g.done).length ? h('p', { class: 'note', style: 'margin-top:8px' }, 'Elkészült: ', Object.entries(g.done).sort((x, y) => y[1] - x[1]).map(([id, y]) => `${PROJECT.get(id)?.name ?? id} (${y})`).join(', '), '.') : null,
      mine ? newProject(a, key, g) : null),
    mine ? budgetForm(a, g, sup) : note('A település döntéseit a játék hozza meg a polgármester és a testület nevében: évente költségvetést készít, és időnként beruházást indít.'),
    sec('Helyi események a játékban', g.log.length ? h('ul', { style: 'margin:0;padding-left:18px;display:grid;gap:4px;font-size:calc(13px*var(--ts))' }, g.log.slice().reverse().map((l, k) => h('li', { key: k }, `${fmtDate(l.day, 'hu', true)}: ${l.text}`))) : empty('Még nem történt említésre méltó helyi esemény.'), note('Kitalált, a játék által generált események.')),
  ];
}
function newProject(a: App, key: string, g: TownGov): V {
  const w = a.w!, free = PROJECTS.filter((d) => !projectBlock(w, key, g, d.id)), id = a.v('gv.p', free[0]?.id ?? ''), fin = a.v<Finance>('gv.f', 'grant'), d = PROJECT.get(id), base = budgetOf(w, key, g).base, extra = w.player?.local?.county ? 0.1 : 0;
  if (!free.length) return h('p', { class: 'note', style: 'margin-top:10px' }, g.proj.length >= 2 ? 'Egyszerre legfeljebb két beruházás futhat.' : 'Most nincs indítható beruházás.');
  return h('div', { style: 'margin-top:12px' }, h('div', { class: 'fr' }, select(d && free.includes(d) ? id : free[0].id, free.map((x) => [x.id, x.name]), (v) => a.set('gv.p', v), 'Beruházás'), select(fin, (Object.keys(FINANCE_HU) as Finance[]).map((f) => [f, FINANCE_HU[f]]), (v) => a.set('gv.f', v), 'Finanszírozás')),
    d ? h('p', { class: 'note', style: 'margin:8px 0' }, `${d.hint} Ára nagyjából ${md(d.cost * base)}, ${num(d.months / 12, 1)} év alatt készül el. `, fin === 'grant' ? `Pályázat: a siker esélye most ${pct(financeChance(g, 'grant', extra), 0)}; az önrész a költségvetést terheli.` : fin === 'loan' ? `Hitel: a Kormány hozzájárulásának esélye most ${pct(financeChance(g, 'loan', extra), 0)}; az adósság az ár összegével nő.` : 'Saját forrás: biztosan elindul, de a teljes ár a működési keretből megy el az építés évei alatt.') : null,
    btn('Beruházás indítása', () => a.do({ k: 'lproj', id: d && free.includes(d) ? id : free[0].id, fin }), { kind: 'pri', small: true }));
}
function budgetForm(a: App, g: TownGov, sup: number): V {
  type D = { tax: number; res: number; spend: number[] }; const d = a.v<D | null>('gv.d', null) ?? { tax: g.tax, res: g.res, spend: g.spend.slice() }, up = (x: Partial<D>): void => a.set('gv.d', { ...d, ...x }), tot = d.spend.reduce((x, y) => x + y, 0) || 1, dirty = !!a.v<D | null>('gv.d', null);
  return sec('Polgármesteri döntések', h('p', { class: 'note' }, sup >= 0.5 ? 'A testületben megvan a többséged: a javaslataid változtatás nélkül átmennek.' : `A testületben nincs többséged (a támogatásod ${pct(sup, 0)}): a módosításoknak csak egy része megy át, a beruházásokhoz alku kell.`),
    slider('Helyi iparűzési adó kulcsa', d.tax, 0, TAX_MAX, 0.1, (v) => up({ tax: v }), (v) => `${num(v, 1)}%`, { sub: 'Több bevétel, de lassítja a helyi gazdaságot. A törvényi felső határ 2%.' }),
    slider('Lakossági helyi adók szintje', d.res * 100, 0, 100, 5, (v) => up({ res: v / 100 }), (v) => `${num(v)}%`, { sub: 'Építményadó, telekadó és hasonlók. Az emelés rontja a hangulatot.' }),
    h('p', { class: 'note', style: 'margin:12px 0 6px' }, 'A működési keret megoszlása (az arányok összege mindig 100%):'),
    AREAS.map((x, k) => slider(x.name, (d.spend[k] / tot) * 100, 2, 45, 1, (v) => { const s = d.spend.map((q) => (q / tot) * 100); s[k] = v; up({ spend: s }); }, (v) => `${num(v)}%`, { key: x.id })),
    h('div', { class: 'acts', style: 'margin-top:10px' }, btn('A testület elé viszem', () => { const r = a.do({ k: 'lbudget', tax: d.tax, res: d.res, spend: d.spend }); if (r.ok) a.set('gv.d', null); }, { kind: 'pri', small: true, off: !dirty }), dirty ? btn('Elvetem', () => a.set('gv.d', null), { small: true, kind: 'ghost' }) : null));
}

/** A helyi pálya lapja a Politikai karrier menüben. */
export function localCareer(a: App): Child {
  const w = a.w!, n = w.nation, p = w.player!, lc = p.local!, st = w.local, r = ROWS[lc.town], led = lc.office === 'mayor' || lc.office === 'capital', E = nextLocal(w.day), ev = lc.pending ? eventDef(lc.pending.kind) : undefined, g = govOf(st, lc.office === 'capital' ? -1 : lc.town);
  const ward = a.v('lc.ward', lc.ward), cty = a.v('lc.cty', !!lc.countyList), canCounty = lc.bloc !== 'FUGG' && r.k !== 1 && r.k !== 2, P = party(n, lc.bloc), run = (office: string): void => { a.do({ k: 'lrun', office, ward, county: cty }); };
  const natFirst = n.id === 'HUN' && w.countries[n.id].nextElection < E, needM = recommendations(lc.town), hasM = collects(lc, lc.town), needW = wardRecommendations(lc.town), hasW = collects(lc, lc.town, true), open = a.v('la.open', ''), area = a.v('la.area', 1);
  return [
    h('div', { class: 'stats', style: 'margin-bottom:16px' }, bar('Heti idő', p.actions, 9, 'hétfőnként újul'), bar('Helyi ismertség', Math.round(lc.known * 100), 100, 'a település választói körében'), bar('Helyi szervezet', Math.round(lc.chapter * 100), 100, 'aktivisták, ajánlásgyűjtők')),
    ev && lc.pending ? h('div', { class: 'card hot', key: 'ev' }, h('h4', null, ev.title), h('p', null, h('small', null, `Helyi ügy · ${Math.max(0, lc.pending.due - w.day)} nap van rá · szimulált esemény`)), h('p', { style: 'margin:8px 0 4px' }, ev.body), h('div', { class: 'list', style: 'margin-top:8px' }, ev.options.map((o, k) => h('button', { key: k, type: 'button', class: 'li', onclick: () => a.do({ k: 'levent', opt: k }) }, h('span', { class: 'm' }, h('b', null, o.label), h('small', null, o.detail)))))) : null,
    offerCard(a), ladderPanel(a),
    sec('Hol tartasz', kv('Település', h('button', { type: 'button', class: 'lnk', onclick: () => a.go('local', { 'loc.sel': lc.town, 'tab.local': 'set' }) }, fullName(r)), `${num(r.p ?? 0)} lakos`), kv('Hovatartozás', P ? h('span', { class: 'ptag' }, dot(P.color), P.short) : blocLabel(w, lc.bloc), P ? 'párttag, országos tisztség nélkül' : 'pártoktól független'), kv('Helyi tisztség', lc.office ? OFFICE_HU[lc.office] : p.nat?.mp ? 'nincs' : OFFICE_HU[lc.office], lc.office ? `${fmtDate(lc.since, 'hu', true)} óta${lc.terms > 1 ? `, ${lc.terms}. ciklus` : ''}` : p.nat?.mp ? 'képviselőként nem tölthetsz be helyi tisztséget' : 'még nincs megválasztott tisztséged'), lc.county ? kv('Vármegyei közgyűlés', 'tag', 'a pályázatoknál és a hitelkérelmeknél számít') : null, natRole(p) && !p.party ? kv('Országos tisztség', natRole(p)!, p.nat?.post ? undefined : 'a részletek lejjebb, az Országgyűlési munka alatt') : null,
      led && g ? [kv('A település hangulata', `${num(g.sat)} pont`, satWord(g.sat)), h('div', { class: 'acts', style: 'margin-top:8px' }, btn('Költségvetés és beruházások', () => a.set('tab.office', 'town'), { small: true, kind: 'pri' }))] : null,
      lc.office ? h('div', { class: 'acts', style: 'margin-top:8px' }, a.v('lc.rs', false) ? [btn('Igen, lemondok', () => { a.do({ k: 'lresign' }); a.set('lc.rs', false); }, { small: true, kind: 'danger' }), btn('Mégsem', () => a.set('lc.rs', false), { small: true, kind: 'ghost' })] : btn('Lemondás a helyi tisztségről', () => a.set('lc.rs', true), { small: true, kind: 'ghost' })) : null,
      lc.office && a.v('lc.rs', false) ? note(lc.office === 'councillor' && lc.via !== 'ward' ? 'A helyedre a kompenzációs lista soron következő jelöltje lép.' : 'A megüresedő tisztséget időközi választás tölti be.') : null,
      lc.county ? note('Vármegyei döntések: hiányzó modul. A vármegyei közgyűlés hatásköreit a törvény (Mötv.) szövegének megnyitása nélkül a játék nem modellezi; a közgyűlési tagság egyelőre csak a pályázatok és a hitelkérelmek esélyét javítja (modell).') : null,
      note('A karaktered kitalált szereplő; a pályája a játék szimulációja.')),
    mpPanel(a), postPanel(a),
    byPanel(a, keyOf(lc.town)), campPanel(a),
    natFirst ? seatPanel(a) : null,
    sec('Következő önkormányzati választás', kv('Időpont', fmtDate(E, 'hu', true), `${num(E - w.day)} nap múlva`), kv('Jelöltséged', lc.run === 'councillor' ? `képviselőjelölt ${art(lc.ward + 1)} ${lc.ward + 1}. választókerületben` : lc.run === 'mayor' ? `polgármesterjelölt${led ? '' : ` (és képviselőjelölt ${art(lc.ward + 1)} ${lc.ward + 1}. választókerületben)`}` : lc.run === 'capital' ? 'főpolgármester-jelölt' : led ? 'hivatalban lévőként újraindulsz' : lc.office === 'councillor' ? 'képviselőként újraindulsz' : 'még nem jelentkeztél', lc.countyList ? 'a vármegyei listán is szerepelsz' : undefined),
      kv('Ajánlások képviselőjelöltséghez', `${num(Math.min(hasW, needW * 9))} / ${num(needW)}`, hasW >= needW ? 'megvan' : 'még kevés'), kv('Ajánlások polgármester-jelöltséghez', `${num(Math.min(hasM, needM * 9))} / ${num(needM)}`, hasM >= needM ? 'megvan' : 'még kevés'),
      h('div', { class: 'fr', style: 'margin-top:10px' }, select(String(ward), Array.from({ length: Math.max(1, r.s[1]) }, (_, k) => [String(k), `${k + 1}. választókerület`] as [string, string]), (v) => a.set('lc.ward', +v), 'Választókerület')), canCounty ? toggle('Indulok a vármegyei listán is', cty, (v) => a.set('lc.cty', v), 'A párt vármegyei listáján; megyei jogú városból és a fővárosból nem lehet.') : null,
      h('div', { class: 'acts', style: 'margin-top:10px' }, btn('Képviselőjelöltként indulok', () => run('councillor'), { small: true }), btn('Polgármesterjelöltként indulok', () => run('mayor'), { small: true, kind: 'pri' }), r.k === 1 ? btn('Főpolgármester-jelöltként indulok', () => run('capital'), { small: true }) : null, lc.run ? btn('Visszalépek', () => run(''), { small: true, kind: 'ghost' }) : null),
      note('Az ajánlások száma törvényi előírás (a kerület választópolgárainak 1%-a; polgármesterjelöltnek tízezer lakosig a választópolgárok 3%-a, százezer lakosig 300, fölötte 500; főpolgármester-jelöltnek 5000). Az, hogy mennyit tudsz összegyűjteni, a játék becslése az ismertséged és a helyi szervezeted alapján. A polgármesterjelölt a választókerületében is indul.'), p.nat?.mp ? note('Országgyűlési képviselőként is indulhatsz helyi tisztségért, de ha megválasztanak, a képviselői mandátumod megszűnik (összeférhetetlenség).') : null),
    sec('Heti teendők', LOCAL_ACTIONS.filter((d) => !d.office || led).map((d) => { const on = open === d.id, off = p.actions < d.cost; return h('div', { key: d.id }, h('button', { type: 'button', class: `li${on ? ' on' : ''}`, onclick: () => a.set('la.open', on ? '' : d.id), 'aria-expanded': on ? 'true' : 'false' }, h('span', { class: 'm' }, h('b', null, d.name), h('small', null, d.hint)), h('span', { class: 'e' }, `${d.cost} idő`)),
      on ? h('div', { class: 'fr', style: 'margin:8px 0 12px' }, d.area ? select(String(area), AREAS.slice(0, NQ).map((x, k) => [String(k), x.name] as [string, string]), (v) => a.set('la.area', +v), 'Terület') : null, btn('Megcsinálom', () => a.do({ k: 'lact', id: d.id, area }), { kind: 'pri', small: true, off })) : null); })),
    natFirst ? null : seatPanel(a),
    national(a),
    sec('Napló', h('ul', { style: 'margin:0;padding-left:18px;display:grid;gap:4px;font-size:calc(13px*var(--ts))' }, p.log.slice(-8).reverse().map((l, k) => h('li', { key: k }, `${fmtDate(l.day, 'hu', true)}: ${l.text}`)))),
  ];
}
const bar = (l: string, v: number, max: number, s: string): V => h('div', { class: 'stat' }, h('span', { class: 'l' }, l), h('span', { class: 'v' }, num(v)), h('div', { style: 'margin:5px 0 3px' }, meter(v / max)), h('span', { class: 's' }, s));
function national(a: App): V | null {
  const w = a.w!, n = w.nation, p = w.player!, lc = p.local!; if (p.party) return sec('Országos pálya', note(`Országos pártot vezetsz (${party(n, p.party)?.short ?? ''}). Az országos teendőidet a Döntések és a Teendők fülön találod; a helyi tisztséged megmarad, amíg miniszterelnök nem leszel.`));
  const P = party(n, lc.bloc), L = P ? actor(n, P.leader) : undefined, led = lc.office === 'mayor' || lc.office === 'capital', okFound = led || lc.terms >= 1 || lc.known >= 0.6 || !!p.nat?.mp, lead = leadChance(w), nm = a.v<string>('ln.name', ''), sh = a.v<string>('ln.short', ''), col = a.v<string>('ln.col', COLORS[4]);
  return sec('Országos pálya', note('A pártelnökséghez két út vezet: megszerzed a pártod elnöki tisztségét a tisztújításon, vagy saját pártot alapítasz. A helyi ismertséged a település országgyűlési választókerületében induló bázist ad az új pártnak.'),
    kv('Pártalapítás feltétele', okFound ? 'teljesül' : 'még nem teljesül', 'polgármesteri múlt, képviselői mandátum vagy legalább 60%-os helyi ismertség, és 12 befolyás'), kv('Befolyásod', num(p.influence)),
    okFound ? h('div', { style: 'margin-top:10px' }, field('Az új párt neve', nm, (v) => a.set('ln.name', v), { max: 50, ph: 'például Városok Szövetsége' }), field('Rövid név', sh, (v) => a.set('ln.short', v), { max: 16, ph: 'például Városok' }), h('div', { class: 'field' }, h('span', null, 'Szín'), h('div', { class: 'sw' }, COLORS.map((c) => h('button', { key: c, type: 'button', class: c === col ? 'on' : '', style: `background:${c}`, 'aria-label': `Szín ${c}`, onclick: () => a.set('ln.col', c) })))),
      btn('Országos pártot alapítok', () => { const r = a.do({ k: 'lnational', how: 'found', party: { name: nm || 'Városok Szövetsége', short: sh || (nm ? nm.slice(0, 12) : 'Városok'), color: col } }); if (r.ok) a.set('tab.office', 'act'); }, { kind: 'pri', small: true, off: p.influence < 12 })) : null,
    P ? h('div', { style: 'margin-top:14px' }, kv(`A ${P.short} elnöke`, L?.name ?? '–', 'a tisztújításon a küldöttek döntenek'), lead ? kv('Esélyed a tisztújításon', pct(lead.ch, 0), lead.open ? 'nyitott verseny: az elnöki tisztség megüresedett' : lead.pm ? 'hivatalban lévő miniszterelnökkel szemben; a párt gyengülése növeli' : 'a hivatalban lévő elnökkel szemben') : null, h('div', { class: 'acts', style: 'margin-top:8px' }, btn('Indulok a pártelnöki tisztségért', () => a.do({ k: 'lnational', how: 'lead' }), { small: true, off: p.influence < 15 })), note('15 befolyásba kerül, és évente egyszer próbálható meg. Az esély a játék modellje: az ismertségeden, a szónoki képességeden, a parlamenti tekintélyeden, a tisztségeden és a párt helyzetén múlik. A sikertelen kihívás rontja a viszonyodat a vezetéssel.')) : null);
}
