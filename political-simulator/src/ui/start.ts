/** Kezdőlap és új játszma: mód, kiindulópont, ország, karakter, párt. */
import { isResidual } from '../world/residual.ts';
import type { App } from '../app/app.ts';
import type { IssueId, Mode, World } from '../world/types.ts';
import { h, type V } from './vdom.ts';
import { btn, dot, empty, field, kv, num, note, pct, sec, seg, select, slider, toggle } from './kit.ts';
import { t } from '../i18n/ui.ts';
import { ROW, SOVEREIGN } from '../world/data.ts';
import { GRADE_HU, GRADE_NOTE, gradeOf } from '../institutions/status.ts';
import { SCENARIOS } from '../institutions/modules/hungary.ts';
import { HIST_SCENARIOS } from '../institutions/modules/hu-history.ts';
import { newGame } from '../game/newgame.ts';
import { type Draft, toNewGame, US_ENTRY, usOffer, usOn, usOwn, usPick } from './start-opts.ts';
import { FIC_IDS, ficHost, ficHosts, ficHu, ficId, ficOffer, ficOn, ficPick } from './start-opts.ts';
import { ficOf } from '../usa/fiction-data.ts';
import { ficAbout } from '../usa/fiction.ts';
import { ISSUES, POLICIES, POLICY } from '../gov/policies.ts';
import { fmtDate, parseDay } from '../core/calendar.ts';
import { flyTo } from './globeview.ts';
import { makeName, poolOf } from '../actors/names.ts';
import { Rng, seedState } from '../core/rng.ts';
import { lookRegion } from '../characters/human.ts';
import { savesList } from './saves.ts';
import { dataPage } from './datapage.ts';
import { snap } from '../gov/parliament.ts';
import { fold } from './match.ts';
import { ROWS, fullName } from '../local/data.ts';
import { canStartIn } from '../local/career.ts';
import { forecastEntry, forecastScreen } from './s-forecast.ts';

type Step = 'menu' | 'mode' | 'where' | 'who' | 'party' | 'load' | 'data';
const MODES: [Mode, string, string][] = [['real', 'Valóságalapú', 'Dokumentált kiinduló állapotból indulsz, a folytatás szimuláció.'], ['alt', 'Alternatív történelem', 'Korábbi kiindulópontot választasz, és onnan másként alakulhat minden.'], ['sandbox', 'Homokozó', 'Átírhatod az országot, a pártokat, a gazdaságot és az eseményeket, menet közben is.'], ['observer', 'Megfigyelő', 'Nem irányítasz senkit. A világ magától fejlődik, évtizedeken át.']];
const COLORS = ['#c94f3d', '#d98324', '#c9a227', '#6f9140', '#2f8f6b', '#2f9fb0', '#3f78c9', '#7a63c7', '#b2559b', '#8c6a4f', '#5f6b76', '#a3324a'];
const FOC: [Draft['focus'], string][] = [['orator', 'Szónok'], ['organiser', 'Szervező'], ['expert', 'Szakértő'], ['diplomat', 'Diplomata']];
const fresh = (): Draft => { const seed = Math.random().toString(36).slice(2, 8); return { mode: 'real', country: 'HUN', scenario: 'hu-2026-12', seed, name: '', sex: Math.random() < 0.5 ? 1 : 0, age: 44, look: 300 + Math.floor(Math.random() * 6000), focus: 'orator', issue: 'health', own: true, party: '', pname: '', pshort: '', color: COLORS[5], urban: 0, pledges: [], events: 1, drift: 1, eco: null, q: '', local: false, town: -1, bloc: 'FUGG', tq: '', us: {} }; };
const probe = new Map<string, World>(); const base = (d: Draft): World => { const k = d.country + d.scenario; let w = probe.get(k); if (!w) { if (probe.size > 3) probe.clear(); w = newGame({ seed: 'elonezet', mode: 'observer', country: d.country, scenario: d.scenario }); probe.set(k, w); } return w; };
export function startScreen(a: App): V {
  if (a.v('fc.open', false)) return forecastScreen(a); // elemző üzemmód: külön képernyő, játékvilág nélkül
  const step = a.v<Step>('st', 'menu'), d = a.v<Draft | null>('draft', null) ?? fresh(); a.ui.draft = d; const up = (x: Partial<Draft>): void => { Object.assign(d, x); a.redraw(); }, go = (s: Step): void => { a.ui['st.pick'] = s === 'where'; if (s === 'who' || s === 'party') preview(a, d); else if (a.stage.place !== 'globe') void a.stage.go('globe', null); if (s === 'where') { flyTo(a, d.country); a.stage.globe?.select(d.country); } else if (s === 'menu' || s === 'mode') { a.stage.globe?.select(null); const G = a.stage.globe; if (G) { G.goal = { ...G.view, dist: 3.4 }; /* új cél, nem a régi átírása: azt a folyamatban lévő repülés nagyításnak venné (camera.ts: step) */ G.spin = 2.2; } } a.set('st', s); };
  const order: Step[] = d.mode === 'observer' || usOwn(d) ? ['mode', 'where'] : ['mode', 'where', 'who', 'party'], i = order.indexOf(step), bar = i >= 0 ? h('div', { class: 'steps', 'aria-label': `${i + 1}. lépés, összesen ${order.length}` }, order.map((s, k) => h('i', { key: s, class: k <= i ? 'on' : '' }))) : null;
  const body = step === 'menu' ? menu(a, go) : step === 'mode' ? mode(d, up) : step === 'where' ? where(a, d, up) : step === 'who' ? who(a, d, up) : step === 'party' ? party(d, up) : step === 'load' ? [h('h2', null, t('Betöltés')), savesList(a)] : [h('h2', null, t('Adatok és források')), dataPage(a)];
  if (step === 'menu') (body as unknown[]).splice(-1, 0, forecastEntry(a));
  const lastStep = i === order.length - 1; return h('div', { class: 'st', key: 'st' }, h('div', null, h('div', { class: 'in', key: step }, bar, body), step === 'menu' ? null : h('div', { class: 'ft' }, btn(t('Vissza'), () => go(i > 0 ? order[i - 1] : 'menu'), { kind: 'ghost' }), i >= 0 ? btn(lastStep ? t('Indítás') : t('Tovább'), () => (lastStep ? launch(a, d) : go(order[i + 1])), { kind: 'pri', off: !!a.busy }) : null)));
}
function preview(a: App, d: Draft): void { const r = ROW.get(d.country)!; void a.stage.go('portrait', null, { cast: { name: d.name || 'Karakter', role: '', sex: d.sex, age: d.age, look: d.look, color: d.own ? d.color : undefined }, reg: lookRegion(r.cont, r.sub) }); }
function menu(a: App, go: (s: Step) => void): V[] {
  const s = a.saves[0], row = (l: string, sub: string, f: () => void, off = false): V => h('button', { type: 'button', onclick: f, disabled: off, key: l }, h('b', null, t(l)), h('small', null, sub));
  return [h('div', { class: 'eyebrow' }, h('i', { class: 'mark' }), h('span', null, '2.0 változat')), h('h1', null, 'Global Political Simulator'), h('p', { class: 'lead' }, 'Alapíts pártot, nyerj választást, kormányozz. A világ közben is él: gazdaság, pártok, szövetségek és válságok alakítják egymást. Magyarországon valós politikusok dokumentált pályával és 3177 település önkormányzata.'),
    h('div', { class: 'menu' }, s ? row('Folytatás', `${s.name} · ${fmtDate(s.day, 'hu', true)}`, () => { a.snd.unlock(); void a.load(s.id); }) : null, row('Új játszma', 'négy játékmód, 190-nél több ország', () => { a.snd.unlock(); a.ui.draft = fresh(); go('mode'); }), row('Betöltés', a.saves.length ? `${a.saves.length} mentés` : 'mentéskód beillesztése', () => go('load')), row('Adatok és források', 'mi dokumentált, mi becsült', () => go('data'))),
    note('Szimuláció. A magyar kezdőpontokon a kormány, az államfő, a pártelnökök és a képviselők, az Egyesült Államok részletes modelljében a név szerint dokumentált tisztségviselők valós személyek, dokumentált tisztségeikkel; minden, ami a játék indulása után történik velük, kitalált. A többi szereplő kitalált, a választási eredmények nem előrejelzések.')];
}
const mode = (d: Draft, up: (x: Partial<Draft>) => void): (V | null)[] => [h('h2', null, t('Játékmód')), h('div', { class: 'pick' }, MODES.map(([m, l, s]) => h('button', { key: m, type: 'button', class: d.mode === m ? 'on' : '', 'aria-pressed': d.mode === m ? 'true' : 'false', onclick: () => up({ mode: m, scenario: m === 'alt' ? SCENARIOS.find((x) => x.mode === 'alt')!.id : SCENARIOS[0].id, country: m === 'alt' ? 'HUN' : d.country }) }, h('b', null, t(l)), h('small', null, s))))];
function where(a: App, d: Draft, up: (x: Partial<Draft>) => void): (V | null)[] {
  const r = ROW.get(d.country)!, w = base(d), c = w.countries[d.country], q = d.q.toLowerCase(), list = SOVEREIGN.filter((x) => (q ? x.hu.toLowerCase().includes(q) || x.en.toLowerCase().includes(q) : true)).sort((x, y) => x.hu.localeCompare(y.hu, 'hu')), pick = (id: string): void => { up({ country: id, party: '', pledges: [], name: '', scenario: id === 'HUN' ? d.scenario : SCENARIOS[0].id }); a.stage.globe?.select(id); flyTo(a, id); }; a.ui['st.onpick'] = pick;
  return [h('h2', null, d.mode === 'alt' ? 'Kiindulópont' : 'Ország és kiindulópont'), d.mode !== 'alt' ? h('div', null, h('p', { class: 'note' }, 'Válassz a földgömbön vagy a listából. Részletes országmodul Magyarországra készült, az Egyesült Államoknak külön bekapcsolható részletes modellje van; a többi ország moduljának állapotát a játékban a Saját ország menü Modul füle mutatja.'), field('Keresés', d.q, (v) => up({ q: v }), { ph: 'például Portugália', enter: () => list[0] && pick(list[0].id) }), h('div', { class: 'list', style: 'max-height:190px;overflow:auto' }, list.slice(0, q ? 20 : 220).map((x) => h('button', { key: x.id, type: 'button', class: `li${x.id === d.country ? ' on' : ''}`, onclick: () => pick(x.id) }, h('span', { class: 'm' }, x.hu), h('span', { class: 'e' }, { detailed: 'részletes modul', basic: 'alapmodul', derived: '' }[gradeOf(x.id)]))), list.length ? null : empty('Nincs ilyen ország a listában.')), d.country && d.country !== 'HUN' ? h('p', { class: 'note', style: 'margin-top:8px' }, d.country === 'USA' && usOn(d) ? 'Egyesült Államok: a részletes modell be van kapcsolva, az általános országmodult ez váltja fel.' : `${ROW.get(d.country)?.hu ?? d.country}: ${GRADE_HU[gradeOf(d.country)]}. ${GRADE_NOTE[gradeOf(d.country)]}`) : null) : null,
    d.country === 'HUN' ? sec('Kiindulópont', h('div', { class: 'pick', style: 'margin-top:0' }, SCENARIOS.filter((s) => d.mode === 'alt' || s.mode === 'real' || d.mode !== 'real').map((s) => h('button', { key: s.id, type: 'button', class: d.scenario === s.id ? 'on' : '', onclick: () => up({ scenario: s.id, party: '' }) }, h('b', null, s.label), h('small', null, s.note))))) : null,
    d.country === 'HUN' && d.mode !== 'real' ? histPick(d, up) : null,
    sec(r.hu, kv('Indulás', fmtDate(w.day)), kv('Kormányforma', SYSTEM[c.inst.system] ?? c.inst.system), kv('Törvényhozás', `${c.inst.lower.name}, ${num(c.inst.lower.seats)} hely`), kv('Népesség', `${num(c.demo.pop, 1)} millió`), kv('Növekedés, infláció', `${pct(c.eco.growth)}, ${pct(c.eco.infl)}`), c.inst.lower.elected ? kv('Következő választás', fmtDate(c.nextElection)) : note('Ebben az országban a törvényhozást jelenleg nem versengő választás tölti fel; megfigyelőként vagy homokozóban érdemes indítani.')),
    usSec(d, up),
    ficSec(a, d, up),
    d.mode === 'sandbox' ? sec('Homokozó', d.eco ? [slider('Növekedés', d.eco.growth * 100, -8, 10, 0.5, (v) => up({ eco: { ...d.eco!, growth: v / 100 } }), (v) => `${num(v, 1)}%`), slider('Infláció', d.eco.infl * 100, -2, 30, 0.5, (v) => up({ eco: { ...d.eco!, infl: v / 100 } }), (v) => `${num(v, 1)}%`), slider('Munkanélküliség', d.eco.unemp * 100, 1, 25, 0.5, (v) => up({ eco: { ...d.eco!, unemp: v / 100 } }), (v) => `${num(v, 1)}%`), slider('Államadósság', d.eco.debt * 100, 0, 200, 5, (v) => up({ eco: { ...d.eco!, debt: v / 100 } }), (v) => `${num(v)}%`)] : btn('Gazdaság átírása', () => up({ eco: { growth: c.eco.growth, infl: c.eco.infl, unemp: c.eco.unemp, debt: c.eco.debt } }), { small: true, kind: 'ghost' }), usOwn(d) ? null : slider('Események gyakorisága', d.events, 0, 3, 0.25, (v) => up({ events: v }), (v) => `${num(v, 2)}×`), usOwn(d) ? null : slider('Politikai hullámzás', d.drift, 0, 3, 0.25, (v) => up({ drift: v }), (v) => `${num(v, 2)}×`), note(usOwn(d) ? 'A szabályokat, a tisztségeket, a pártokat és az eseményeket indulás után az Egyesült Államok képernyőjének Homokozó fülén módosíthatod.' : 'A pártokat, a választási rendszert és az eseményeket indulás után a Homokozó panelen módosíthatod.')) : null];
}
/** A részletes amerikai modell kapcsolója: mi ez, mibe kerül, és ha most nem érhető el, miért. */
function usSec(d: Draft, up: (x: Partial<Draft>) => void): V {
  const o = usOffer(d), on = usOn(d), play = d.country === 'USA';
  return sec('Egyesült Államok – részletes modell', toggle(play ? 'Részletes modell bekapcsolása' : 'Részletes modell a háttérben', on, (v) => up(usPick(d, v)), undefined, !o.ok),
    o.ok ? null : h('p', { class: 'note uswhy' }, o.why), usOwn(d) && d.mode !== 'observer' ? h('p', { class: 'note' }, US_ENTRY) : null,
    note('50 tagállam, megyék, választókerületek, Kongresszus és választások minden szinten, a 2027. január 1-jei dokumentált állapotból indulva; minden későbbi esemény szimuláció. Több számítást kér: a világ léptetése nagyjából másfélszer annyi ideig tart, és a mentés is nagyobb.'));
}
/** A szereposztások egysoros jellemzése a választógombon. */
const FIC_KIND: Readonly<Record<string, string>> = { riverdale: 'nem hivatalos rajongói modul: egy sorozat kitalált városa és szereplői mint nyitó helyzet', kestrel: 'a játékhoz írt, önálló kitalált kisváros, ugyanazokkal a szabályokkal' };
/** A fiktív város moduljának kapcsolója: kikapcsolt alapállás, szereposztás, befogadó megye, a modul tájékoztatója és ismertetője. */
function ficSec(a: App, d: Draft, up: (x: Partial<Draft>) => void): V {
  const o = ficOffer(d), on = ficOn(d), id = ficId(d), D = ficOf(id), more = a.v('st.ficab', false);
  return h('div', { class: 'ficst', key: 'ficst' }, sec('Fiktív város (választható modul)', toggle('Fiktív város bekapcsolása', on, (v) => up(ficPick(d, { on: v })), undefined, !o.ok),
    o.ok ? null : h('p', { class: 'note ficwhy' }, o.why),
    on ? [h('div', { class: 'pick', key: 'ids' }, FIC_IDS.map((x) => h('button', { key: x, type: 'button', class: x === id ? 'on' : '', 'aria-pressed': x === id ? 'true' : 'false', onclick: () => up(ficPick(d, { id: x })) }, h('b', null, ficHu(x)), h('small', null, FIC_KIND[x] ?? '')))),
      h('p', { class: 'ficnt', key: 'nt' }, h('span', { class: 'ub fic' }, D.badge), ' ', D.notice),
      h('div', { class: 'field', key: 'host' }, h('span', null, 'Befogadó megye (modellfeltevés)'), select(ficHost(d), ficHosts(id).filter((x) => x.bad === null).map((x): [string, string] => [x.h, x.hu]), (v) => up(ficPick(d, { host: v })), 'Befogadó megye')),
      h('button', { type: 'button', class: 'lnk ficab', key: 'ab', 'aria-expanded': more ? 'true' : 'false', onclick: () => a.set('st.ficab', !more) }, more ? 'Ismertető elrejtése' : 'Ismertető a modulról'), more ? h('ul', { class: 'ul', key: 'abl' }, ficAbout(id).filter((t) => t !== D.notice).map((t, i) => h('li', { key: i }, t))) : null] : null,
    note('Egy kitalált amerikai kisváros lakókkal, családokkal, cégekkel, iskolákkal és helyi választásokkal egy valós megyében. Kitalált adatai a dokumentált amerikai adatoktól mindenütt jelöléssel elkülönítve jelennek meg. Csak az új játszma indításakor kapcsolható be.')));
}
export const SYSTEM: Record<string, string> = { parliamentary: 'parlamentáris köztársaság', monarchy: 'alkotmányos monarchia', presidential: 'elnöki köztársaság', semipresidential: 'félelnöki köztársaság', directorial: 'testületi kormányzás', oneparty: 'egypártrendszer', absolute: 'abszolút monarchia', theocratic: 'teokratikus köztársaság', transitional: 'átmeneti kormányzás' };
const named = (d: Draft): void => { if (d.name) return; const r = ROW.get(d.country)!; d.name = makeName(new Rng(seedState(d.seed + d.sex + d.look)), poolOf(d.country, r.sub), d.sex); };
function who(a: App, d: Draft, up: (x: Partial<Draft>) => void): (V | null)[] {
  named(d); const re = (x: Partial<Draft>): void => { up(x); preview(a, d); };
  return [h('h2', null, t('Karakter')), h('div', { style: 'height:12px' }), field('Név', d.name, (v) => up({ name: v }), { max: 40 }), h('div', { class: 'fr', style: 'margin-bottom:14px' }, seg([['1', 'Nő'], ['0', 'Férfi']], String(d.sex), (v) => { d.name = ''; re({ sex: +v as 0 | 1 }); }, 'Nem'), btn('Másik arc', () => re({ look: d.look + 41 }), { kind: 'ghost' })), slider('Életkor', d.age, 25, 75, 1, (v) => { up({ age: v }); clearTimeout(ageT); ageT = setTimeout(() => preview(a, d), 350) as unknown as number; }, (v) => `${v} év`), sec('Erősség', seg(FOC, d.focus, (v) => up({ focus: v }), 'Erősség'), note({ orator: 'Jobban beszél és szerepel: gyűlések, viták, interjúk.', organiser: 'Gyorsabban épít szervezetet, jobban fogja össze a pártot.', expert: 'Erős gazdasági és szakpolitikai tudás, hatékonyabb kormányzás.', diplomat: 'Könnyebben köt megállapodást itthon és külföldön.' }[d.focus])), sec('Szívügye', select(d.issue, Object.entries(ISSUES), (v) => up({ issue: v as IssueId }), 'Szívügye'), note('Az arcot és a testet a program számolja, valós személyt nem ábrázol.'))];
}
let ageT = 0;
function party(d: Draft, up: (x: Partial<Draft>) => void): (V | null)[] {
  const w = base(d), n = w.nation, ps = n.parties.filter((p) => p.active && !isResidual(p)).sort((a, b) => (n.support[b.id] ?? 0) - (n.support[a.id] ?? 0)); if (!d.own && !d.party) d.party = ps[0]?.id ?? '';
  const hu = d.country === 'HUN' && !!w.local && w.local.kind !== 'none'; if (!hu) d.local = false;
  return [h('h2', null, hu ? 'Pálya és párt' : t('Párt')), h('div', { style: 'height:12px' }), seg([['1', 'Saját párt'], ['0', 'Meglévő párt élén'], ...(hu ? [['2', 'Helyi pálya'] as [string, string]] : [])], d.local ? '2' : d.own ? '1' : '0', (v) => up({ own: v === '1', local: v === '2' }), 'Pálya'),
    d.local ? localStart(d, up, ps) : d.own ? h('div', { style: 'margin-top:16px' }, field('A párt neve', d.pname, (v) => up({ pname: v }), { max: 50, ph: 'például Új Lendület Mozgalom' }), field('Rövid név', d.pshort, (v) => up({ pshort: v }), { max: 16, ph: 'például Lendület' }), h('div', { class: 'field' }, h('span', null, 'Szín'), h('div', { class: 'sw' }, COLORS.map((c) => h('button', { key: c, type: 'button', class: c === d.color ? 'on' : '', style: `background:${c}`, 'aria-label': `Szín ${c}`, onclick: () => up({ color: c }) })))), slider('Hol épít bázist?', d.urban, -1, 1, 0.1, (v) => up({ urban: v }), (v) => (v < -0.35 ? 'vidéken' : v > 0.35 ? 'nagyvárosban' : 'mindenütt')),
      sec('Induló program', d.pledges.map((x, i) => { const p = POLICY.get(x.policy)!; return h('div', { key: x.policy, class: 'kv' }, h('span', null, p.name), h('b', null, `${num(n.policy[p.id], p.step < 1 ? 1 : 0)} → ${num(x.target, p.step < 1 ? 1 : 0)} ${p.unit}`, h('button', { type: 'button', class: 'lnk', style: 'margin-left:10px', onclick: () => up({ pledges: d.pledges.filter((_, j) => j !== i) }) }, 'törlés'))); }), d.pledges.length < 5 ? h('div', { class: 'fr', style: 'margin-top:8px' }, select('', [['', 'Vállalás hozzáadása'], ...POLICIES.filter((p) => !d.pledges.some((x) => x.policy === p.id)).flatMap((p) => [[p.id + '|1', p.up], [p.id + '|-1', p.down]] as [string, string][])], (v) => { if (!v) return; const [id, s] = v.split('|'), p = POLICY.get(id)!; up({ pledges: [...d.pledges, { policy: id, target: snap(p, n.policy[id] + +s * 2 * p.step) }] }); }, 'Vállalás')) : null, note('A választók később számon kérik. Kevés, megvalósítható vállalás többet ér a hosszú listánál.')))
      : h('div', { class: 'pick' }, ps.map((p) => h('button', { key: p.id, type: 'button', class: d.party === p.id ? 'on' : '', onclick: () => up({ party: p.id }) }, h('b', null, dot(p.color), p.name), h('small', null, `${pct(n.support[p.id] ?? 0)} támogatottság · ${n.mps.filter((m) => m.party === p.id).length} képviselő${n.government?.parties.includes(p.id) ? ' · kormányon' : ''}`))), note(ps.some((p) => n.actors[p.leader]?.q) ? 'A valós pártok választási eredményei és a kezdőnapi vezetőik dokumentáltak. Ha egy meglévő párt élére lépsz, az elnöki tisztséget a kitalált szereplőd veszi át; a korábbi, valós elnök távozik a tisztségből (szimulált esemény).' : 'A valós pártok választási eredményei dokumentáltak, a játékbeli vezetőik kitaláltak.'))];
}
/** Helyi pálya indítása: település és hovatartozás. */
function localStart(d: Draft, up: (x: Partial<Draft>) => void, ps: World['nation']['parties']): V {
  const q = fold(d.tq), all = ROWS.map((r, i) => [r, i] as const).filter(([, i]) => canStartIn(i)).sort((x, y) => (y[0].p ?? 0) - (x[0].p ?? 0)), list = all.filter(([r]) => !q || fold(fullName(r)).includes(q)); if (d.town < 0 || !canStartIn(d.town)) d.town = all[0]?.[1] ?? -1;
  return h('div', { style: 'margin-top:16px' }, note('Helyi politikusként kezdesz, országos tisztség nélkül. Képviselő, polgármester, a fővárosban főpolgármester lehetsz, és innen léphetsz országos pályára. A pálya a tízezer lakosnál népesebb településeken és a fővárosi kerületekben érhető el.'),
    field('Település keresése', d.tq, (v) => up({ tq: v }), { ph: 'például Szeged vagy XI. kerület' }), h('div', { class: 'list', style: 'max-height:210px;overflow:auto' }, list.slice(0, 60).map(([r, i]) => h('button', { key: i, type: 'button', class: `li${i === d.town ? ' on' : ''}`, onclick: () => up({ town: i }) }, h('span', { class: 'm' }, fullName(r)), h('span', { class: 'e' }, `${num(r.p ?? 0)} lakos`))), list.length ? null : empty('Nincs ilyen település a listában.')),
    sec('Hovatartozás', select(d.bloc, [['FUGG', 'Független'], ...ps.map((p) => [p.id, `${p.name} tagja`] as [string, string])], (v) => up({ bloc: v }), 'Hovatartozás'), note('Párttagként a párt jelöltje lehetsz, és a párt országos népszerűsége rád is hat. Függetlenként csak a saját ismertségedre számíthatsz, de senkihez nem kötődsz.')));
}
function launch(a: App, d: Draft): void {
  if (a.busy) return; if (d.mode !== 'observer' && !usOwn(d)) named(d); a.busy = 'Világ felépítése'; a.stage.loading = { what: 'Világ felépítése', k: 0.3 }; a.redraw();
  const o = toNewGame(d);
  setTimeout(() => { try { a.stage.loading = null; a.start(o); } catch (e) { a.toast(`Nem sikerült elindítani: ${(e as Error).message}`, false); } a.busy = ''; a.redraw(); }, 40);
}
void parseDay;
/** Történelmi kezdőpontok (1990–2014): előkészített, hiányos adatkészletek; a kiválasztottnál külön látszik, mi valós és mi hiányzik. */
function histPick(d: Draft, up: (x: Partial<Draft>) => void): V {
  const cur = HIST_SCENARIOS.find((s) => s.id === d.scenario);
  return sec('Történelmi kezdőpontok (előkészítve, hiányos)', note('Korábbi választások utáni kezdőnapok a hivatalos eredménnyel, a korabeli pártokkal, kormánnyal és választási szabályokkal. Egyik sem teljes: a hiányok listája a kiválasztott kezdőpont alatt olvasható. A kezdőnap után minden a szimuláció terméke, nem történelmi tény.'),
    h('div', { class: 'pick', style: 'margin-top:8px' }, HIST_SCENARIOS.map((s) => h('button', { key: s.id, type: 'button', class: d.scenario === s.id ? 'on' : '', 'aria-pressed': d.scenario === s.id ? 'true' : 'false', onclick: () => up({ scenario: s.id, party: '', local: false }) }, h('b', null, s.label), h('small', null, `${s.complete} · ${s.hist.rules.seats} mandátum · ${s.parties.filter((p) => p.seats).map((p) => p.short).join(', ')}`)))),
    cur ? h('div', { class: 'hist', key: cur.id }, h('h4', null, 'Valós, forrással igazolt'), h('ul', { class: 'ul' }, cur.real.map((x, i) => h('li', { key: i }, x))), h('h4', null, 'Hiányzik vagy közelítés'), h('ul', { class: 'ul' }, cur.missing.map((x, i) => h('li', { key: i }, x))), note('A források és az évenkénti részletek: docs/TORTENELMI_KEZDOPONTOK.md.')) : null);
}
