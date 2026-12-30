/**
 * Homokozó képernyő (a Global Political Simulator 2.0 homokozójának mintájára): a szabályokat megkerülő beavatkozások.
 * Szabályos játékban a képernyő homokozó-ág nyitását kínálja (az eredeti játék megmarad); homokozóban füleken érhetők el
 * az intézmény mutatói, a pénzügyek, a kinevezések, az oktatók áthívása, az események és az országkörnyezet.
 * A képernyő csak parancsot ad: hogy mi hajtható végre, azt a szimuláció dönti el (sim/sandbox.ts).
 */
import { box, btn, empty, ev, field, grid, h, head, kv, note, pts, sec, select, slider, tabs, toggle, type Child, type V } from './kit.ts';
import { propCard } from './s-work.ts';
import { who } from './view.ts';
import { countryName, relation } from '../sim/context.ts';
import { deptOf, liveDepts, liveInsts, teachersOf } from '../sim/core.ts';
import { FACS, MAJOR_HU, RANKS, capFirst, headOf, viceTitle } from '../sim/dims.ts';
import { EVENT_HU } from '../sim/events.ts';
import { opBase } from '../sim/finance.ts';
import { fmtM } from '../sim/gov.ts';
import { CTX_FIELDS } from '../sim/sandbox.ts';
import { num } from '../engine/index.ts';
import type { App, Screen } from './app.ts';

type Tab = 'inst' | 'fin' | 'lead' | 'staff' | 'ev' | 'ctx';
const START = 'A beállított érték kiindulópont: a szimuláció innen a rendes szabályai szerint számol tovább.';
const NOT_REAL = 'A homokozóban kapott eredmény szimuláció: nem valós adat és nem előrejelzés.';
const EV_NOTE: Record<string, string> = { donor: 'egy magántámogató feltételhez kötött összeget ajánl', protest: 'a hallgatói önkormányzat nyílt levélben tiltakozik', petition: 'az oktatók egy csoportja a bérek és a munkafeltételek javítását kéri', offer: 'egy ismert oktatót másik intézmény hív', pressure: 'a fenntartó elvárást fogalmaz meg az intézmény vezetésével szemben', crisis: 'az épület vagy egy terem állapota azonnali döntést kíván', conflict: 'két generált oktató szakmai vitája személyes ellentétté válik', invite: 'egy külföldi intézmény vendégszereplésre hív' };
const LINKS: [Screen, string][] = [['cur', 'Tantervek, felvételi, módszerek'], ['depts', 'Tanszékek'], ['arts', 'Művészeti élet, műsorpolitika'], ['fin', 'Pénzügyek'], ['infra', 'Infrastruktúra'], ['intl', 'Nemzetközi kapcsolatok'], ['senate', 'Szenátus']];

export function sandbox(a: App): Child {
  const m = a.m!, i = a.i;
  if (!m.sandbox) return [head('Homokozó', 'ez a játék szabályos játék'), h('div', { class: 'pb', key: 'sb-off' }, grid(
    sec('Homokozó-ág a mostani állapotból', h('p', null, 'A szabályos játékban a változásokhoz a szabályos út vezet: javaslat, szavazás, választás. A homokozóban ezek megkerülhetők, ezért homokozó csak külön ágban nyitható: a játék másolata homokozóként folytatódik, az eredeti játék pedig megmarad.'),
      h('div', { class: 'acts' }, btn('Homokozó-ágat nyitok a mostani állapotból', () => void a.branch(), { kind: 'pri', ico: 'branch' })),
      note('Az ág megnyitása előtt a mostani állás elmentődik; az eredeti játék és a mentései érintetlenek maradnak, és a Mentések képernyőről bármikor folytathatók. ', NOT_REAL)),
    sec('Mit lehet a homokozóban?', kv('Szabályok', 'azonnali életbe léptetés', 'tanterv, felvételi, vizsgarend, módszerek, bérek, tandíj, tanszékek, műsorpolitika szavazás nélkül'), kv('Vezetés', 'kinevezés választás nélkül', 'rektor, rektorhelyettes, dékán, tanszékvezető'), kv('Oktatók', 'áthívás másik intézményből', 'pályázat és mérlegelés nélkül'),
      kv('Mutatók', 'presztízs, elégedettség', 'közvetlenül beállítható'), kv('Pénzügyek', 'támogatás, adósság, vagyon', 'megszorítás bevezetése vagy feloldása'), kv('Események', 'azonnali indítás', 'tiltakozás, petíció, adomány, politikai nyomás, rendkívüli választás'), kv('Környezet', 'az országok állapota', 'önálló világban: kormányzati szándék, autonómia, infláció, növekedés'),
      note('Minden beavatkozás „Homokozó:” jelzéssel, külön fajtaként kerül a krónikába. Valós személy dokumentált álláspontja, szakmai profilja és jellemzői a homokozóban sem írhatók át.'))))];
  const tab = a.get<Tab>('sb-tab', 'inst'), log = m.chron.filter((c) => c.kind === 'sandbox').slice(-14).reverse(), K = (k: string): string => `sb-${k}-${i.id}`, run = (c: Record<string, unknown>, clear: string[] = []): void => { if (a.cmd({ k: 'sandbox', inst: i.id, ...c }).ok) for (const k of clear) a.set(k, undefined); };
  const body = (): V => {
    if (tab === 'inst') {
      const pr = a.get<number>(K('pr'), i.prestige), ss = a.get<number>(K('ss'), i.ssat), ts = a.get<number>(K('ts'), i.tsat), same = Math.abs(pr - i.prestige) < 0.005 && Math.abs(ss - i.ssat) < 0.005 && Math.abs(ts - i.tsat) < 0.005, open = i.proposals.filter((p) => p.state === 'open');
      return grid(
        sec('Az intézmény mutatói', slider('Presztízs', pr, 0.05, 0.98, 0.01, (v) => a.set(K('pr'), v), pts, { sub: `most: ${pts(i.prestige)}` }), slider('Hallgatói elégedettség', ss, 0.05, 0.95, 0.01, (v) => a.set(K('ss'), v), pts, { sub: `most: ${pts(i.ssat)}` }), slider('Oktatói elégedettség', ts, 0.05, 0.95, 0.01, (v) => a.set(K('ts'), v), pts, { sub: `most: ${pts(i.tsat)}` }),
          h('div', { class: 'acts' }, btn('Beállítom', () => run({ op: 'inst', prestige: pr, ssat: ss, tsat: ts }, [K('pr'), K('ss'), K('ts')]), { kind: 'pri', off: same })), note(START, ' Az elégedettség a hallgatók és az oktatók egyéni elégedettségével együtt mozdul.')),
        sec('A szabályok közvetlen szerkesztése', toggle('Közvetlen szerkesztés', a.direct, (on) => a.setDirect(on), 'a többi képernyő javaslatai szavazás nélkül, azonnal életbe lépnek a megtekintett intézményben'),
          h('div', { class: 'acts', style: 'margin-top:10px' }, LINKS.map(([s, l]) => btn(l, () => a.go(s), { small: true, key: s }))), note('Bekapcsolva bármelyik intézmény szabályai átírhatók: az intézmény a felső sávban vagy a Nemzetközi kapcsolatok képernyőn választható ki.')),
        h('section', { class: 'sec zfull' }, h('h3', null, 'Napirenden lévő javaslatok', open.length ? h('i', { class: 'n' }, String(open.length)) : null), open.length ? open.map((p) => propCard(a, p)) : empty('Nincs nyitott javaslat.'), note('A nyitott javaslatok szavazás nélkül életbe léptethetők vagy levehetők a napirendről.')));
    }
    if (tab === 'fin') {
      const F = i.fin, base = opBase(m, i), g = a.get<number>(K('g'), 0), d0 = base > 0 ? Math.min(1.5, F.debt / base) : 0, e0 = base > 0 ? Math.min(10, F.endow / base) : 0, d = a.get<number | undefined>(K('d'), undefined), e = a.get<number | undefined>(K('e'), undefined), au = a.get<boolean | undefined>(K('au'), undefined);
      const c: Record<string, unknown> = { op: 'fin' }; if (g) c.grant = g; if (d !== undefined) c.debt = d; if (e !== undefined) c.endow = e; if (au !== undefined && au !== !!F.austerity) c.austerity = au;
      return grid(
        sec('Pénzügyi helyzet', kv('Készpénz', fmtM(F.cash, i)), kv('Adósság', fmtM(F.debt, i)), kv('Alapítványi vagyon', fmtM(F.endow, i)), kv('Éves működési alap', fmtM(base, i), 'bérek és igazgatás'), kv('Megszorítás', F.austerity ? `${F.austerity} óta érvényben` : 'nincs')),
        sec('Beavatkozás', slider('Egyszeri támogatás vagy elvonás', g, -0.5, 2, 0.05, (v) => a.set(K('g'), v), (v) => (v ? `${v > 0 ? '+' : '−'}${fmtM(Math.abs(v) * base, i)}` : 'nincs'), { sub: 'az éves működési alap arányában; a készpénzt növeli vagy csökkenti' }),
          slider('Adósság', d ?? d0, 0, 1.5, 0.05, (v) => a.set(K('d'), v), (v) => fmtM(v * base, i), { sub: d === undefined ? 'változatlan' : 'új érték' }), slider('Alapítványi vagyon', e ?? e0, 0, 10, 0.25, (v) => a.set(K('e'), v), (v) => fmtM(v * base, i), { sub: e === undefined ? 'változatlan' : 'új érték' }),
          toggle('Megszorítás érvényben', au ?? !!F.austerity, (on) => a.set(K('au'), on), 'felvételi stop az oktatói karban, kisebb szabad keret'),
          h('div', { class: 'acts' }, btn('Beállítom', () => run(c, [K('g'), K('d'), K('e'), K('au')]), { kind: 'pri', off: Object.keys(c).length < 2 })), note(START, ' A megszorítást a szimuláció az év végi zárásnál maga is bevezetheti vagy feloldhatja.')));
    }
    if (tab === 'lead') {
      const O: [string, string, string | null][] = [['rector|', capFirst(headOf(i)), i.rector], ...Object.keys(i.vices).map((k): [string, string, string | null] => ['vice|' + k, capFirst(viceTitle(i, k)), i.vices[k]]),
        ...Object.keys(i.deans).filter((k) => liveDepts(i).some((x) => x.fac === k)).map((k): [string, string, string | null] => ['dean|' + k, `Dékán: ${FACS[k] ?? k}`, i.deans[k]]), ...liveDepts(i).map((x): [string, string, string | null] => ['head|' + x.id, `Tanszékvezető: ${x.name}`, x.head])];
      const of0 = a.get<string>(K('of'), O[0][0]), cur = O.find((o) => o[0] === of0) ?? O[0], [office, key] = cur[0].split('|');
      const T = teachersOf(m, i).filter((t) => !t.t!.guest && t.t!.rank < 4 && t.id !== cur[2] && (office === 'rector' || t.id !== i.rector) && (office === 'head' ? t.dept === key : office === 'dean' ? deptOf(i, t.dept ?? '')?.fac === key : true)).sort((x, y) => y.t!.rank - x.t!.rank || y.fame - x.fame || (x.id < y.id ? -1 : 1));
      const w0 = a.get<string>('sb-who', ''), w = T.some((t) => t.id === w0) ? w0 : T[0]?.id ?? '', P = m.people[w];
      return grid(
        sec('Kinevezés választás nélkül', h('div', { class: 'fr', style: 'margin-bottom:6px' }, select(cur[0], O.map((o) => [o[0], o[1]] as [string, string]), (v) => a.set(K('of'), v), 'Tisztség')), kv('Most betölti', cur[2] ? who(a, cur[2], { tag: true }) : 'betöltetlen'),
          T.length ? [h('div', { class: 'fr', style: 'margin-top:10px' }, select(w, T.map((t) => [t.id, `${t.name} – ${RANKS[t.t!.rank]}, ${MAJOR_HU[t.major]}${t.q ? ' (valós személy)' : t.you ? ' (te)' : ''}`] as [string, string]), (v) => a.set('sb-who', v), 'Kinevezett')),
            h('div', { class: 'acts' }, btn('Kinevezem', () => run({ op: 'office', office, of: key, who: w }), { kind: 'pri' }), P ? btn('Adatlap', () => a.open('person', P.id), { kind: 'quiet' }) : null)] : empty(office === 'head' ? 'A tanszéknek nincs más kinevezhető oktatója.' : office === 'dean' ? 'A karnak nincs más kinevezhető oktatója.' : 'Nincs más kinevezhető oktató.'),
          note('Dékán a kar, tanszékvezető a tanszék oktatója lehet; a hivatalban lévő rektor más tisztséget nem kaphat. A korábbi tisztségviselő oktatóként folytatja.'),
          P?.q ? note('Valós személy kinevezése a játékos beavatkozása: a krónika jelzi, hogy nem dokumentált tény.') : null),
        sec('A vezetés ma', O.slice(0, 1 + Object.keys(i.vices).length).map((o) => kv(o[1], o[2] ? who(a, o[2], { tag: true }) : 'betöltetlen')), kv(`Következő ${headOf(i)}választás`, num(Math.max(0, Math.round((i.nextRector - m.day) / 30))) + ' hónap múlva'),
          note('Rendkívüli vezetőválasztás az Események fülön írható ki.')));
    }
    if (tab === 'staff') {
      const q0 = a.get<string>('sb-q', ''), q = q0.trim().toLowerCase(), all = liveInsts(m).filter((o) => o.id !== i.id).flatMap((o) => teachersOf(m, o)).filter((t) => !t.you), L = (q ? all.filter((t) => t.name.toLowerCase().includes(q)) : all).sort((x, y) => y.fame - x.fame || (x.id < y.id ? -1 : 1)).slice(0, 16);
      return grid(
        h('section', { class: 'sec zfull' }, h('h3', null, `Oktató áthívása ide: ${i.short}`), h('div', { style: 'max-width:420px' }, field('Keresés név szerint', q0, (v) => a.set('sb-q', v), { max: 40, ph: 'például: Jacobs' })),
          L.length ? h('div', { class: 'zcards' }, L.map((t) => h('div', { class: 'card', key: t.id }, h('h4', null, who(a, t.id, { tag: true })), h('small', null, `${MAJOR_HU[t.major]} · ${RANKS[t.t!.rank]} · ${m.insts[t.inst ?? '']?.short ?? '–'} · ismertség ${pts(t.fame)}`), h('div', { class: 'acts' }, btn('Áthívom', () => run({ op: 'hire', who: t.id }), { small: true }))))) : empty('Nincs találat.'),
          note(q ? '' : 'A lista a többi intézmény legismertebb oktatóit mutatja; név szerint bárki megkereshető. ', 'Az áthívott oktató a szakjának megfelelő tanszékre kerül. Valós személy áthívása a játékos beavatkozása: a krónika jelzi, hogy nem dokumentált tény.')));
    }
    if (tab === 'ev') return grid(
      sec('Esemény indítása', EVENT_HU.map(([k, l]) => h('button', { key: k, type: 'button', class: 'opt', onclick: () => run({ op: 'event', kind: k }) }, h('b', null, l), h('small', null, EV_NOTE[k]))),
        note('Az esemény ugyanúgy zajlik le, mintha magától indult volna: ha rektorként te döntesz, a Pályám képernyőre kerül, különben az intézmény vezetése dönt. Személyes vita csak generált szereplők között indulhat.')),
      sec('Választás', h('button', { type: 'button', class: 'opt', onclick: () => run({ op: 'event', kind: 'election' }) }, h('b', null, `Rendkívüli ${headOf(i)}választás`), h('small', null, 'a szenátus most szavaz; a megbízatás innen számít')), kv('A soros választás', num(Math.max(0, Math.round((i.nextRector - m.day) / 30))) + ' hónap múlva')));
    const iso = a.get<string>('sb-iso', i.iso), c = m.ctx[iso] ?? m.ctx[i.iso], own = c.src === 'own', isos = Object.keys(m.ctx).sort((x, y) => countryName(x).localeCompare(countryName(y), 'hu')), opts = isos.map((k) => [k, countryName(k)] as [string, string]);
    const o0 = a.get<string>('sb-iso2', isos.find((k) => k !== c.iso) ?? c.iso), o = o0 === c.iso ? isos.find((k) => k !== c.iso) ?? o0 : o0, rel0 = Math.round(relation(m, c.iso, o)), rel = a.get<number>(`sb-rel-${c.iso}-${o}`, rel0), vals: Record<string, unknown> = {}; let changed = false;
    const rows = CTX_FIELDS.map(([k, name, lo, hi, sub]) => { const key = `sb-c-${c.iso}-${k}`, v = a.get<number>(key, c[k]), pct = k === 'infl' || k === 'growth', f = (x: number): string => (pct ? `${num(x * 100, 1)}%` : lo < 0 ? (Math.round(x * 100) > 0 ? '+' : '') + pts(x) : pts(x)); if (Math.abs(v - c[k]) >= 0.0005) { vals[k] = v; changed = true; }
      return slider(name, v, lo, hi, pct ? 0.005 : lo < 0 ? 0.05 : 0.01, (x) => a.set(key, x), f, { sub: `${sub ? sub + ' · ' : ''}most: ${f(c[k])}`, key: k, off: !own }); });
    return grid(
      sec('Ország', h('div', { class: 'fr', style: 'margin-bottom:14px' }, select(c.iso, opts, (v) => a.set('sb-iso', v), 'Ország')), own ? [rows, h('div', { class: 'acts' }, btn('Beállítom', () => { if (a.cmd({ k: 'sandbox', op: 'ctx', iso: c.iso, ...vals }).ok) for (const [k] of CTX_FIELDS) a.set(`sb-c-${c.iso}-${k}`, undefined); }, { kind: 'pri', off: !changed })), note(START, ' A kormányzati szándék a következő kormányváltásig érvényes.')]
        : box('sim', 'Összekapcsolt világ', h('p', null, `${countryName(c.iso)} állapota a politikai szimulációból érkezik (kormány, költségvetés, infláció, autonómia), ezért itt nem írható át. Az intézményekre vonatkozó beavatkozások összekapcsolt világban is működnek.`))),
      sec('Két ország viszonya', h('div', { class: 'fr', style: 'margin-bottom:14px' }, select(o, opts.filter((x) => x[0] !== c.iso), (v) => a.set('sb-iso2', v), 'Másik ország')), slider(`${countryName(c.iso)} – ${countryName(o)}`, rel, -100, 100, 5, (v) => a.set(`sb-rel-${c.iso}-${o}`, v), (v) => (v > 0 ? '+' : '') + num(v), { sub: `most: ${rel0 > 0 ? '+' : ''}${rel0} · a rossz viszony nehezíti a cserét és a jelentkezést`, off: !own || m.ctx[o]?.src !== 'own' }),
        h('div', { class: 'acts' }, btn('Beállítom', () => { if (a.cmd({ k: 'sandbox', op: 'rel', a: c.iso, b: o, v: rel }).ok) a.set(`sb-rel-${c.iso}-${o}`, undefined); }, { off: rel === rel0 || !own || m.ctx[o]?.src !== 'own' })), own && m.ctx[o]?.src === 'own' ? null : note('Összekapcsolt világban az országok viszonya a politikai szimulációból érkezik.')));
  };
  return [head(['Homokozó', m.parent ? h('span', { class: 'tg sim' }, 'ág') : null], `${i.name} · minden beavatkozás a krónikába kerül`, tabs<Tab>([['inst', 'Intézmény'], ['fin', 'Pénzügyek'], ['lead', 'Vezetés'], ['staff', 'Oktatók'], ['ev', 'Események'], ['ctx', 'Környezet']], tab, (x) => a.set('sb-tab', x))),
    h('div', { class: 'pb', key: 'sb-' + tab + i.id }, body(), h('section', { class: 'sec', style: 'margin-top:26px' }, h('h3', null, 'Beavatkozások a krónikában', m.stats.sandbox ? h('i', { class: 'n' }, String(m.stats.sandbox)) : null), log.length ? log.map((c, k) => h('div', { key: k }, ev(c.day, c.text))) : empty('Még nem volt beavatkozás.'), note(NOT_REAL)))];
}
