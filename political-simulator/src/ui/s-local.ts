/** Önkormányzatok: települések, vármegyék, főváros – a hivatalos 2024-es eredmény és a játék szimulált állapota, forrásmegjelöléssel. */
import type { App } from '../app/app.ts';
import type { Page } from './shell.ts';
import type { LocalState, LocalSummary, Nation } from '../world/types.ts';
import { type Child, h, type V } from './vdom.ts';
import { btn, dot, empty, field, iconBtn, kv, note, num, pct, sec, select, stat, tabs } from './kit.ts';
import { bars, gradient, rgb, seq, stack, table } from './charts.ts';
import { fold } from './match.ts';
import { fmtDate, parseDay, ymd } from '../core/calendar.ts';
import { BLOC_COLOR, BLOC_HU, COUNTIES, COUNTY_OF, KIND_HU, LOCAL, ROWS, blocOf, fullName, groupName, isMixed, type Settlement } from '../local/data.ts';
import { capitalRule, councilShape, localElectionDay, threshold } from '../local/rules.ts';
import { mayorIsDocumented, mayorName, summarize } from '../local/sim.ts';

type Tab = 'ov' | 'set' | 'cty' | 'bp' | 'rule';
export const blocName = (n: Nation, b: string): string => n.parties.find((p) => p.id === b)?.short ?? BLOC_HU[b] ?? b;
export const blocColor = (n: Nation, b: string): string => n.parties.find((p) => p.id === b)?.color ?? BLOC_COLOR[b] ?? '#8d8f96';
const btag = (n: Nation, b: string): V => h('span', { class: 'ptag' }, dot(blocColor(n, b)), blocName(n, b));
const origin = (doc: boolean, year: number): V => h('span', { class: `orig ${doc ? 'real' : 'fict'}`, title: doc ? 'A Nemzeti Választási Iroda jogerős eredménye' : 'A játékban tartott, szimulált választás eredménye' }, doc ? 'dokumentált · NVI 2024' : `szimuláció · ${year}`);
const countyName = (m: string): string => (m === '01' ? 'Budapest' : COUNTY_OF.get(m)?.n ?? '');
const FOLDED = ROWS.map((r) => fold(fullName(r)));
const D24 = parseDay(LOCAL.election);
/** A 2024-es választás része-e a játék idővonalának: csak ha a játék a választás után indult. A korábban induló játékban a 2024-es eredmény nem történt meg, ezért nem is jelenik meg. */
const has24 = (a: App): boolean => a.w!.start >= D24;
/** A következő általános önkormányzati választás napja. */
export function nextLocal(day: number): number { for (let y = ymd(day).y; ; y++) { const d = localElectionDay(y); if (d !== null && d > day) return d; } }
const sorted = (o: Record<string, number>): [string, number][] => Object.entries(o).sort((a, b) => b[1] - a[1]);
const leg = (n: Nation, l: [string, number][], max = 8): V => h('div', { class: 'leg', style: 'margin-top:7px' }, l.slice(0, max).map(([b, k]) => h('span', { key: b }, dot(blocColor(n, b)), `${blocName(n, b)} ${num(k)}`)), l.length > max ? h('span', { key: '_' }, `és további ${l.length - max}`) : null);
const comp = (n: Nation, l: [string, number][], total: number): V => h('div', null, stack(l.map(([b, k]) => [blocName(n, b), blocColor(n, b), k]), total, total / 2), leg(n, l));
const barsOf = (n: Nation, o: Record<string, number>, k = 7): V => { const l = sorted(o).slice(0, k), max = Math.max(1, ...l.map((x) => x[1])); return bars(l.map(([b, v]) => ({ name: blocName(n, b), color: blocColor(n, b), v, val: num(v) })), max); };

/** Rövid jelölőnév táblázatba: országos pártnál a párt neve, helyi szervezetnél a rövidített hivatalos név. */
const gShort = (g: number): string => { const b = blocOf(g), nm = groupName(g); return b === 'FUGG' ? 'független' : b !== 'CIV' && b !== 'ELL' ? BLOC_HU[b] ?? nm : nm.length > 30 ? nm.slice(0, 28).trimEnd() + '…' : nm; };
const LIST_BLOCS = ((): string[] => { const v: Record<string, number> = {}; for (const c of COUNTIES) for (const [g, k] of c.l) { const b = blocOf(g); if (b !== 'CIV' && b !== 'FUGG') v[b] = (v[b] ?? 0) + k; } return Object.entries(v).sort((a, b) => b[1] - a[1]).map((x) => x[0]); })();
// ---------- térkép ----------
export const LOC_THEMES: [string, string][] = [['mayor', 'Polgármester jelölő szervezete'], ['council', 'A testület legnagyobb csoportja'], ['share', 'A polgármester szavazataránya'], ['list', '2024: a legerősebb lista'], ['lshare', '2024: egy lista aránya'], ['turnout', '2024: részvétel'], ['pop', 'Népesség'], ['dens', 'Népsűrűség']];
let NONE = '#343b48';
interface Paint { colors: string[]; cat?: [string, string, number][]; scale?: [string, string, string]; note?: string; value: (i: number) => string }
/** Világos felületen a sötétebb jelenti a többet, sötéten a világosabb: a skála a témával fordul. */
let lightRamp = false; const ramp = (t: number): [number, number, number] => seq(lightRamp ? 1 - t : t);
const classes = (v: number[], lo: number, hi: number, log = false): string[] => v.map((x) => { if (!Number.isFinite(x)) return NONE; const t = log ? (Math.log(Math.max(x, lo)) - Math.log(lo)) / (Math.log(hi) - Math.log(lo)) : (x - lo) / (hi - lo); return rgb(ramp(Math.round(Math.max(0, Math.min(1, t)) * 6) / 6)); });
const themesOf = (a: App): [string, string][] => (has24(a) ? LOC_THEMES : LOC_THEMES.filter(([k]) => !['list', 'lshare', 'turnout'].includes(k)));
export function localPaint(a: App): Paint {
  lightRamp = a.theme === 'light'; NONE = lightRamp ? '#c6ccd6' : '#343b48';
  const w = a.w!, n = w.nation, st = w.local!, id0 = a.v<string>('loc.theme', 'mayor'), id = themesOf(a).some(([k]) => k === id0) ? id0 : 'mayor', cnt: Record<string, number> = {}, cat = (b: string[]): Paint['cat'] => { for (const x of b) cnt[x] = (cnt[x] ?? 0) + 1; return sorted(cnt).map(([k, c]) => [k ? blocName(n, k) : 'nincs adat', k ? blocColor(n, k) : NONE, c]); };
  if (id === 'mayor' || id === 'council' || id === 'share') {
    if (st.kind === 'none') return { colors: ROWS.map(() => NONE), note: 'A kezdőnaphoz nincs betöltött hivatalos eredmény; a térkép az első, játékban tartott választás után színeződik.', value: () => 'nincs adat' };
    if (id === 'share') { const v = ROWS.map((_, i) => (st.mayor[i] ? st.share[i] / 1000 : NaN)); return { colors: classes(v, 0.3, 1), scale: ['30%', '65%', '100%'], note: 'Száz százalék: egyetlen jelölt indult.', value: (i) => (Number.isFinite(v[i]) ? pct(v[i]) : 'nincs polgármester') }; }
    const b = ROWS.map((r, i) => (id === 'mayor' ? st.mayor[i] ?? '' : st.council[i]?.[0]?.[0] ?? (isMixed(r) ? '' : 'FUGG')));
    return { colors: b.map((x) => (x ? blocColor(n, x) : NONE)), cat: cat(b), value: (i) => (b[i] ? blocName(n, b[i]) : 'nincs adat') };
  }
  if (id === 'list') { const b = ROWS.map((r) => (r.l?.length ? blocOf(r.l.slice().sort((x, y) => y[1] - x[1])[0][0]) : '')); return { colors: b.map((x) => (x ? blocColor(n, x) : NONE)), cat: cat(b), note: 'Vármegyei, Budapesten fővárosi listás szavazatok. A megyei jogú városokban nincs vármegyei listás szavazás.', value: (i) => (b[i] ? `${blocName(n, b[i])} listája` : 'nincs listás szavazás') }; }
  if (id === 'lshare') { const b = a.v<string>('loc.bloc', LIST_BLOCS[0]), v = ROWS.map((r) => (r.l?.length && r.lv ? r.l.reduce((q, [g, k]) => q + (blocOf(g) === b ? k : 0), 0) / r.lv : NaN)), hi = b === LIST_BLOCS[0] ? 0.8 : 0.4; return { colors: classes(v, 0, hi), scale: ['0%', pct(hi / 2, 0), `${pct(hi, 0)} vagy több`], note: 'Vármegyei, Budapesten fővárosi listás szavazatok aránya az érvényes szavazatokból. A megyei jogú városokban nincs vármegyei listás szavazás.', value: (i) => (Number.isFinite(v[i]) ? `${BLOC_HU[b] ?? b}: ${pct(v[i])}` : 'nincs listás szavazás') }; }
  if (id === 'turnout') { const v = ROWS.map((r) => (r.pm ? r.pm[4] / r.v : NaN)); return { colors: classes(v, 0.35, 0.9), scale: ['35%', '62%', '90%'], value: (i) => (Number.isFinite(v[i]) ? pct(v[i]) : 'nincs adat') }; }
  if (id === 'pop') { const v = ROWS.map((r) => r.p ?? NaN); return { colors: classes(v, 100, 200000, true), scale: ['100 fő', '4500', '200 ezer'], value: (i) => `${num(v[i])} lakos` }; }
  const v = ROWS.map((r) => (r.p && r.a ? r.p / (r.a / 100) : NaN)); return { colors: classes(v, 8, 3000, true), scale: ['8 fő/km²', '155', '3000'], value: (i) => `${num(v[i], v[i] < 100 ? 1 : 0)} fő/km²` };
}
/** A térkép állapotának hozzáigazítása a játékhoz: színek, kijelölés, buborék. */
export function syncLocalMap(a: App): Paint | null {
  const m = a.lmap, w = a.w; if (!m || !w?.local) return null; const p = localPaint(a), st = w.local, n = w.nation; m.setColors(p.colors); m.select(a.v('loc.sel', -1));
  m.tip = (i) => { const r = ROWS[i], nm = st.kind === 'none' ? '' : mayorName(st, i); return [fullName(r), `${KIND_HU[r.k]} · ${countyName(r.m)}`, nm ? `Polgármester: ${nm} (${blocName(n, st.mayor[i])})` : 'Polgármester: nincs adat', ...(a.v<string>('loc.theme', 'mayor') === 'mayor' ? [] : [p.value(i)])]; };
  m.onPick = (i) => pickRow(a, i, false); return p;
}
export function pickRow(a: App, i: number, fly = true): void { a.ui['loc.sel'] = i; a.ui['tab.local'] = 'set'; if (a.panel === 'closed') a.panel = 'open'; a.lmap?.select(i); if (fly && i >= 0) a.lmap?.focusRow(i); a.redraw(); }
/** A térkép vezérlői és jelmagyarázata. */
export function localHud(a: App): Child {
  const p = syncLocalMap(a), m = a.lmap; if (!p || !m) return null; const sel = a.v('loc.sel', -1), narrow = innerWidth <= 760 || innerWidth / innerHeight <= 0.9, open = a.v('loc.leg', !narrow), th = a.v<string>('loc.theme', 'mayor');
  return [h('div', { class: 'hl', key: 'lhl' }, h('div', { class: 'box' }, h('div', { class: 'fr', style: 'flex-wrap:nowrap;gap:6px' }, select(themesOf(a).some(([k]) => k === th) ? th : 'mayor', themesOf(a), (v) => a.set('loc.theme', v), 'Térképi téma'), narrow ? iconBtn(open ? 'up' : 'down', open ? 'Jelmagyarázat elrejtése' : 'Jelmagyarázat', () => a.set('loc.leg', !open), open) : null),
    has24(a) && th === 'lshare' && open ? h('div', { style: 'margin-top:8px' }, select(a.v<string>('loc.bloc', LIST_BLOCS[0]), LIST_BLOCS.slice(0, 8).map((b) => [b, BLOC_HU[b] ?? b] as [string, string]), (v) => a.set('loc.bloc', v), 'Lista')) : null,
    open && p.cat ? h('div', { class: 'leg sq' }, p.cat.slice(0, 9).map(([l, c, k]) => h('span', { key: l }, dot(c), `${l} ${num(k)}`))) : null,
    open && p.scale ? h('div', null, h('div', { class: 'grad', style: `background:${gradient(ramp)}` }), h('div', { class: 'gl' }, p.scale.map((x, i) => h('span', { key: i }, x)))) : null, open && p.note ? h('p', { class: 'note', style: 'max-width:300px' }, p.note) : null)),
    h('div', { class: 'hr', key: 'lhr' }, iconBtn('up', 'Nagyítás', () => m.zoomBy(1.7)), iconBtn('down', 'Kicsinyítés', () => m.zoomBy(1 / 1.7)), iconBtn('expand', 'Egész ország', () => m.home()), sel >= 0 && !narrow ? iconBtn('search', 'A kijelölt település', () => m.focusRow(sel)) : null)];
}

// ---------- panel ----------
function statusBox(a: App): V {
  const w = a.w!, st = w.local!, nx = nextLocal(w.day), left = nx - w.day;
  return h('div', { class: 'stats' }, stat('Állapot', st.kind === 'doc' ? 'hivatalos eredmény' : st.kind === 'sim' ? 'szimuláció' : 'nincs adat', st.kind === 'none' ? 'a kezdőnaphoz' : fmtDate(st.day, 'hu', true)), stat('Település', num(ROWS.length), '23 fővárosi kerülettel'), stat('Következő választás', fmtDate(nx, 'hu', true), left > 730 ? `${num(left / 365.25, 1)} év múlva` : `${num(left)} nap múlva`));
}
function overview(a: App): Child {
  const w = a.w!, n = w.nation, st = w.local!;
  if (st.kind === 'none') return [statusBox(a), sec('Miért nincs adat?', h('p', null, `Ez a játék ${ymd(w.start).y}-ban indult. Az akkor hivatalban lévő polgármesterek és testületek a 2014-es, illetve a 2019-es választás eredményéből következnek; ezek hivatalos adatai még nincsenek betöltve, a 2024-es eredményt pedig nem vetítjük vissza a múltba.`), note('Az első, játékban tartott önkormányzati választás után a települések szimulált eredménnyel jelennek meg. A települések határa, népessége és a választókerületek beosztása a 2024-es hivatalos adatból származik.')), rulesBrief(a)];
  const s: LocalSummary = st.kind === 'sim' ? st.log.at(-1)! : summarize(st), cap = st.capital, tot = Object.values(s.mayors).reduce((x, y) => x + y, 0), ct = sorted(s.county), cs = sorted(s.seats);
  return [statusBox(a), st.kind === 'sim' ? note('A játékban tartott választás eredménye szimuláció: nem valós eredmény és nem előrejelzés. A hivatalban maradt, 2024-ben megválasztott polgármesterek neve dokumentált; az újonnan megválasztottak kitalált szereplők.') : note('A jelenlegi állapot a 2024. június 9-i általános önkormányzati választás jogerős eredménye (Nemzeti Választási Iroda).'),
    sec(`Polgármesterek jelölő szervezet szerint (${num(tot)})`, barsOf(n, s.mayors), note('Független: jelölő szervezet nélkül indult. Helyi szervezet: nem országos párt jelöltje. Ellenzéki összefogás: több ellenzéki párt közös jelöltje 2024-ben.')),
    sec('A 166 nagyobb település polgármesterei', barsOf(n, s.towns), note('A tízezer lakos feletti települések és a fővárosi kerületek, ahol egyéni választókerületek és kompenzációs lista van.')),
    sec('Testületi helyek a nagyobb településeken', comp(n, cs, cs.reduce((x, y) => x + y[1], 0))),
    sec('Vármegyei közgyűlések', comp(n, ct, ct.reduce((x, y) => x + y[1], 0)), h('div', { class: 'acts', style: 'margin-top:10px' }, btn('Vármegyék részletesen', () => a.set('tab.local', 'cty'), { small: true }))),
    cap ? sec('Főváros', kv('Főpolgármester', cap.name, h('span', null, btag(n, cap.bloc), ' · ', pct(cap.share / 1000))), kv('Fővárosi Közgyűlés', comp(n, cap.seats, cap.seats.reduce((x, y) => x + y[1], 0))), h('div', { class: 'acts', style: 'margin-top:10px' }, btn('Főváros részletesen', () => a.set('tab.local', 'bp'), { small: true }))) : null,
    st.log.length ? sec('Választások ebben a játékban', table({ head: ['Nap', 'Részvétel', 'Gazdát cserélt szék', 'Legtöbb nagyobb település'], rows: st.log.slice().reverse().map((e) => [fmtDate(e.day, 'hu', true), pct(e.turnout), num(e.flips), sorted(e.towns).slice(0, 2).map(([b, k]) => `${blocName(n, b)} ${k}`).join(', ')]) })) : null,
    sec('Forrás', note(`${LOCAL.source}. Letöltve: ${LOCAL.retrieved}. Népesség és terület: ${LOCAL.population.source} (${LOCAL.population.date}).`))];
}
function list(a: App): Child {
  const w = a.w!, n = w.nation, st = w.local!, q = a.v('loc.q', ''), m = a.v('loc.m', ''), k = a.v('loc.k', ''), f = fold(q.trim()), hits: number[] = [];
  ROWS.forEach((r, i) => { if ((!m || r.m === m) && (!k || String(r.k) === k) && (!f || FOLDED[i].includes(f))) hits.push(i); }); hits.sort((x, y) => (f && FOLDED[x].startsWith(f) ? 0 : 1) - (f && FOLDED[y].startsWith(f) ? 0 : 1) || (ROWS[y].p ?? 0) - (ROWS[x].p ?? 0));
  return [field('Település keresése', q, (v) => a.set('loc.q', v), { ph: 'például Kecskemét', max: 40 }), h('div', { class: 'fr', style: 'margin-bottom:10px' }, select(m, [['', 'Minden vármegye'], ...COUNTIES.map((c) => [c.m, c.m === '01' ? 'Budapest' : c.n] as [string, string])], (v) => { a.set('loc.m', v); if (v) a.lmap?.focusRows(ROWS.map((r, i) => (r.m === v ? i : -1)).filter((i) => i >= 0)); else a.lmap?.home(); }, 'Vármegye'), select(k, [['', 'Minden típus'], ['1', 'Fővárosi kerület'], ['2', 'Megyei jogú város'], ['3', 'Város'], ['4', 'Község']], (v) => a.set('loc.k', v), 'Településtípus')),
    h('p', { class: 'note', style: 'margin:0 0 6px' }, `${num(hits.length)} település, népesség szerint.${hits.length > 80 ? ' Az első 80 látszik; szűkíts kereséssel vagy a térképen kattintva.' : ''}`),
    hits.length ? h('div', { class: 'list' }, hits.slice(0, 80).map((i) => { const r = ROWS[i], b = st.mayor[i]; return h('button', { key: i, type: 'button', class: 'li', onclick: () => pickRow(a, i) }, h('span', { class: 'm' }, h('b', null, fullName(r)), h('small', null, `${KIND_HU[r.k]} · ${countyName(r.m)} · ${num(r.p ?? 0)} lakos`)), b ? h('span', { class: 'ptag', title: 'A polgármester jelölő szervezete' }, dot(blocColor(n, b)), blocName(n, b)) : null); })) : empty('Nincs ilyen település.')];
}
function sheet(a: App, i: number): Child {
  const w = a.w!, n = w.nation, st = w.local!, r: Settlement = ROWS[i], doc = st.kind === 'doc', mdoc = st.kind !== 'none' && mayorIsDocumented(st, i), nm = st.kind === 'none' ? '' : mayorName(st, i), b = st.mayor[i] ?? '', year = st.day ? ymd(st.day).y : 0, km2 = (r.a ?? 0) / 100, G = (g: number): string => groupName(g);
  const body: [string, number][] = st.kind === 'none' ? [] : st.council[i] ?? [['FUGG', r.s[0]]], pm = r.pm, h24 = has24(a);
  return [h('div', { class: 'acts', style: 'margin-bottom:10px' }, btn('Vissza a listához', () => { a.ui['loc.sel'] = -1; a.lmap?.select(-1); a.redraw(); }, { small: true, ico: 'left' }), btn('Mutasd a térképen', () => a.lmap?.focusRow(i), { small: true, ico: 'search' })),
    h('h3', { style: 'font-size:19px;margin:0 0 2px' }, fullName(r)), h('p', { class: 'note', style: 'margin:0 0 10px' }, `${KIND_HU[r.k]} · ${countyName(r.m)}`),
    h('div', { class: 'stats' }, stat('Népesség', num(r.p ?? 0), 'KSH, 2024. január 1.'), stat('Terület', `${num(km2, km2 < 100 ? 1 : 0)} km²`, km2 ? `${num((r.p ?? 0) / km2, 0)} fő/km²` : undefined), stat('Választópolgár', num(r.v), '2024. június 9.')),
    h24 ? null : note('A népesség és a választópolgárok száma 2024-es hivatalos adat: a játék kezdőnapjára vonatkozó települési adat még nincs betöltve. A 2024-es választás eredménye ebben a játékban nem jelenik meg, mert ebben az idővonalban még nem történt meg.'),
    sec('Polgármester', nm ? [kv(nm, btag(n, b), origin(mdoc, mdoc ? 2024 : st.since[i])), kv('Megválasztva', mdoc ? '2024' : String(st.since[i]), mdoc ? 'korábbi megbízatásairól nincs betöltött adat' : 'kitalált szereplő, a játékban megválasztva'), kv('Szavazataránya', pct(st.share[i] / 1000), doc && pm ? `${num(pm[2])} szavazat a ${num(pm[3])} érvényesből` : st.kind === 'sim' && mdoc ? `a ${year}. évi szimulált választáson` : undefined),
      doc && pm ? [kv('Jelöltek száma', String(pm[5])), pm[6] !== undefined && pm[7] !== undefined ? kv('Második helyezett jelölője', h('span', { class: 'ptag' }, dot(BLOC_COLOR[blocOf(pm[6])] ?? '#888'), G(pm[6])), `${num(pm[7])} szavazat`) : null, kv('Részvétel', pct(pm[4] / r.v), `${num(pm[4])} megjelent`)] : null,
      mdoc ? note(`Jelölő szervezete 2024-ben: ${pm ? G(pm[1]) : '–'}.`) : null] : empty(st.kind === 'none' ? 'A kezdőnaphoz nincs betöltött adat.' : 'A 2024-es általános választáson itt nem született polgármesteri eredmény.')),
    sec('Képviselő-testület', kv('Létszám', `${r.s[0]} képviselő és a polgármester`, isMixed(r) ? `${r.s[1]} egyéni választókerület, ${r.s[2]} kompenzációs hely` : 'egyéni listás választás'),
      st.kind === 'none' ? empty('Nincs adat.') : doc ? [h('div', { style: 'margin:10px 0 4px' }, stack(r.b.map(([g, k]) => [G(g), BLOC_COLOR[blocOf(g)] ?? '#888', k]), r.s[0])), h('div', { class: 'list' }, r.b.map(([g, k]) => h('div', { class: 'kv wrap', key: g }, h('span', null, dot(BLOC_COLOR[blocOf(g)] ?? '#888'), G(g)), h('b', null, `${k} hely`)))), h('p', { style: 'margin-top:6px' }, origin(true, 2024))] : [h('div', { style: 'margin:10px 0 4px' }, comp(n, body, r.s[0])), h('p', { style: 'margin-top:6px' }, origin(false, year)), note('A szimulált testületben a helyi szervezetek egy csoportként szerepelnek.')]),
    isMixed(r) && st.kind !== 'none' ? sec('Egyéni választókerületek', table(doc ? { head: ['Kerület', 'Győztes jelölője', 'Szavazat', 'Második'], rows: r.w!.map((x, j) => [`${j + 1}.`, x && x.w !== null ? gShort(x.w) : 'nincs eredmény', x?.c[0] ? num(x.c[0][1]) : '–', x?.c[1] ? `${gShort(x.c[1][0])} ${num(x.c[1][1])}` : '–']) } : h24 ? { head: ['Kerület', 'Győztes', '2024-ben nyert'], rows: r.w!.map((x, j) => [`${j + 1}.`, blocName(n, st.wards[i]?.[j] ?? ''), x && x.w !== null ? gShort(x.w) : '–']) } : { head: ['Kerület', 'Győztes'], rows: r.w!.map((_, j) => [`${j + 1}.`, blocName(n, st.wards[i]?.[j] ?? '')]) }), note('A kerületek határa nincs a térképen: az NVI a szavazókörök címjegyzékét teszi közzé, kerülethatárt nem.')) : null,
    h24 && isMixed(r) && r.x?.length ? sec('Kompenzációs listák 2024-ben', table({ head: ['Lista', 'Töredékszavazat', 'Mandátum'], rows: r.x.map(([g, v, k, o]) => [gShort(g) + (o > 1 ? ` (${pct(threshold(o), 0)}-os küszöb)` : ''), num(v), String(k)]) }), note('A küszöb az összes töredékszavazat 5 százaléka, két szervezet közös listájánál 10, háromnál vagy többnél 15. A kiosztás 1–3–5–7… osztósorral történik.')) : null,
    h24 && r.l?.length ? sec(r.m === '01' ? 'Fővárosi listás szavazatok itt, 2024' : 'Vármegyei listás szavazatok itt, 2024', bars(r.l.slice().sort((x, y) => y[1] - x[1]).slice(0, 7).map(([g, v]) => ({ name: G(g), color: BLOC_COLOR[blocOf(g)] ?? '#888', v: v / (r.lv || 1), val: pct(v / (r.lv || 1)) })), Math.max(0.4, ...r.l.map((x) => x[1] / (r.lv || 1)))), note(`${num(r.lv ?? 0)} érvényes szavazat.`)) : null,
    sec('Következő választás', kv('Általános önkormányzati választás', fmtDate(nextLocal(w.day), 'hu', true)), kv('A lakosságszám szerinti testület', `${councilShape(r.p ?? 0).size} fő`, 'a KSH lakónépességével számolva; a törvény a lakcímnyilvántartást használja')),
    sec('Korábbi eredmények és helyi ügyek', note((h24 ? 'A 2024-es eredmény betöltve. ' : '') + 'A 2014-es és a 2019-es hivatalos eredmény, a település költségvetése, helyi döntései és helyi eseményei még nem részei a játéknak.'))];
}
function counties(a: App): Child {
  const w = a.w!, n = w.nation, st = w.local!, open = a.v('loc.cty', ''), doc = st.kind === 'doc';
  if (st.kind === 'none') return [empty('A kezdőnaphoz nincs betöltött közgyűlési összetétel.'), rulesBrief(a)];
  return [note(doc ? 'A vármegyei közgyűlések összetétele a 2024-es hivatalos eredmény szerint. A megyei jogú városok lakói nem szavaznak a vármegyei listákra.' : 'A vármegyei közgyűlések összetétele a játékban tartott, szimulált választás szerint.'),
    h('div', { class: 'list' }, COUNTIES.filter((c) => c.m !== '01').map((c) => { const l = st.counties[c.m] ?? [], on = open === c.m; return h('div', { key: c.m, style: 'padding:10px 0;border-bottom:1px solid var(--ln)' },
      h('button', { type: 'button', class: 'li', style: 'border:0;padding:0 0 6px', 'aria-expanded': on ? 'true' : 'false', onclick: () => { a.set('loc.cty', on ? '' : c.m); if (!on) a.lmap?.focusRows(ROWS.map((r, i) => (r.m === c.m ? i : -1)).filter((i) => i >= 0)); } }, h('span', { class: 'm' }, h('b', null, c.n), h('small', null, `${c.s} tagú közgyűlés · legnagyobb: ${l[0] ? blocName(n, l[0][0]) : '–'}`))),
      stack(l.map(([b, k]) => [blocName(n, b), blocColor(n, b), k]), c.s, c.s / 2),
      on ? h('div', { style: 'margin-top:8px' }, leg(n, l), doc ? [table({ head: ['Lista', 'Szavazat', 'Arány', 'Mandátum'], rows: c.l.map(([g, v, k]) => [groupName(g), num(v), pct(v / c.valid), String(k)]) }), note(`Részvétel: ${pct(c.cast / c.v)}. A mandátumokat a d'Hondt-módszer osztja ki az 5, közös listánál 10, illetve 15 százalékot elért listák között.`)] : null, h('div', { class: 'acts', style: 'margin-top:8px' }, btn('Települései', () => { a.ui['loc.m'] = c.m; a.ui['loc.sel'] = -1; a.set('tab.local', 'set'); }, { small: true }))) : null); }))];
}
function capital(a: App): Child {
  const w = a.w!, n = w.nation, st = w.local!, cap = st.capital, doc = st.kind === 'doc', rule = capitalRule(st.day || w.day), bp = ROWS.map((r, i) => [r, i] as const).filter(([r]) => r.k === 1);
  if (!cap) return [empty('A kezdőnaphoz nincs betöltött fővárosi eredmény.'), rulesBrief(a)];
  return [sec('Főpolgármester', kv(cap.name, btag(n, cap.bloc), origin(doc || (cap.since === 2024 && cap.name === LOCAL.bp.c[0][0]), cap.since)), kv('Szavazataránya', pct(cap.share / 1000)), kv('Megválasztva', String(cap.since)),
      doc ? [table({ head: ['Jelölt', 'Jelölő', 'Szavazat', 'Arány'], rows: LOCAL.bp.c.map(([nm, g, v]) => [nm, groupName(g), num(v), pct(v / LOCAL.bp.valid, 2)]) }), note(`Részvétel: ${pct(LOCAL.bp.cast / LOCAL.bp.v)}. Forrás: Nemzeti Választási Iroda, jogerős eredmény.`)] : null),
    sec('Fővárosi Közgyűlés', comp(n, cap.seats, cap.seats.reduce((x, y) => x + y[1], 0)), note(rule === 'list' ? 'A közgyűlés a főpolgármesterből és 32, fővárosi listán választott tagból áll; a helyeket az 5 százalékot elért listák között a d\'Hondt-módszer osztja ki.' : 'A közgyűlés tagja a főpolgármester, a 23 kerületi polgármester és 9, kompenzációs listáról bejutó képviselő (a 2014 és 2019 közötti szabály).'), doc ? table({ head: ['Lista', 'Szavazat', 'Arány', 'Mandátum'], rows: COUNTY_OF.get('01')!.l.map(([g, v, k]) => [groupName(g), num(v), pct(v / COUNTY_OF.get('01')!.valid), String(k)]) }) : null),
    sec('A 23 kerület', h('div', { class: 'list' }, bp.map(([r, i]) => h('button', { key: i, type: 'button', class: 'li', onclick: () => pickRow(a, i) }, h('span', { class: 'm' }, h('b', null, fullName(r)), h('small', null, `${mayorName(st, i) || 'nincs adat'} · ${num(r.p ?? 0)} lakos`)), st.mayor[i] ? btag(n, st.mayor[i]) : null))))];
}
function rulesBrief(a: App): V {
  const w = a.w!, rule = capitalRule(nextLocal(w.day));
  return sec('A következő választás szabályai', kv('Időpont', fmtDate(nextLocal(w.day), 'hu', true), nextLocal(w.day) >= parseDay('2024-06-09') ? 'az európai parlamenti választással egy napon' : 'október második vasárnapja'), kv('Megbízatás', '5 év'), kv('Polgármester', 'egy forduló, a legtöbb szavazat nyer'), kv('Tízezer lakosig', 'egyéni lista: a legtöbb szavazatot kapott 2, 4, 6 vagy 8 jelölt'), kv('Tízezer lakos felett', 'egyéni választókerületek és kompenzációs lista'), kv('Vármegyei közgyűlés', 'listás választás, d\'Hondt-módszer'), kv('Fővárosi Közgyűlés', rule === 'list' ? 'főpolgármester és 32 listás hely' : 'főpolgármester, 23 kerületi polgármester, 9 kompenzációs hely'));
}
function rules(a: App): Child {
  return [rulesBrief(a),
    sec('A testület létszáma', table({ head: ['Lakosság', 'Egyéni', 'Kompenzációs', 'Összesen'], rows: [['100 főig', '2', '–', '2'], ['1000 főig', '4', '–', '4'], ['5000 főig', '6', '–', '6'], ['10 000 főig', '8', '–', '8'], ['25 000 főig', '8', '3', '11'], ['50 000 főig', '10', '4', '14'], ['75 000 főig', '12', '5', '17'], ['100 000 főig', '14', '6', '20'], ['100 000 fő felett', '+1 minden 10 ezer után', '+1 minden 25 ezer után', '']] }), note('A polgármester a testület tagja, a táblázat nélküle számol. Forrás: 2010. évi L. törvény a helyi önkormányzati képviselők és polgármesterek választásáról.')),
    sec('Mi ellenőrzött?', note('A kompenzációs kiosztás mind a 166 érintett településen, a 19 vármegyei lista és a fővárosi lista mandátumai a hivatalos szavazatszámokból újraszámolva megegyeznek a hivatalos eredménnyel. A testületi létszámok a KSH lakónépességével a küszöbök közelében térhetnek el, mert a törvény a lakcímnyilvántartás adatát használja.')),
    sec('A szimuláció feltevései', h('ul', { style: 'margin:0;padding-left:18px;display:grid;gap:5px' }, ['A pártok helyi erejét a játék országos modellje adja választókerületenként; a település eltérése a 2024-es listás szavazatok szerkezetéből származik.', 'A hivatalban lévő polgármester előnnyel indul, amely a megbízatások számával csökken; leköszönésének esélye idővel nő.', 'Az azonos oldalon álló pártok szavazóinak egy része a tábor legerősebb jelöltjére szavaz.', 'A több párt közös jelöltjeként megválasztott vagy megszűnt párthoz tartozó tisztségviselő a játékban személyes jelöltként indul újra.', 'A helyi szervezetek ereje a 2024-es kerületi eredményekhez igazodik; az új polgármesterek kitalált szereplők.'].map((x, i) => h('li', { key: i }, x))), note('Ezek modellfeltevések, nem tények. A szimulált eredmény nem valós eredmény és nem előrejelzés.')),
    sec('Ami még hiányzik', h('ul', { style: 'margin:0;padding-left:18px;display:grid;gap:5px' }, ['A 2014-es és a 2019-es hivatalos eredmény (ezért a 2024 előtt induló játékokban az első helyi választásig nincs települési állapot).', 'A választókerületek határa a térképen.', 'Időközi választások, a polgármester és a testület közötti viszony, feloszlatás.', 'Települési költségvetés, helyi döntések, helyi események, helyi politikai pálya a játékosnak.', 'Nemzetiségi önkormányzatok.'].map((x, i) => h('li', { key: i }, x))))];
}
export function local(a: App): Page {
  const w = a.w!, st = w.local; if (w.nation.id !== 'HUN' || !st) return { title: 'Önkormányzatok', body: empty('A települési szintű önkormányzati modul egyelőre Magyarországra készült el. Más országokban a helyi választás a régiók szintjén szerepel.') };
  const tab = a.v<Tab>('tab.local', 'ov'), sel = a.v('loc.sel', -1);
  return { title: 'Önkormányzatok', sub: st.kind === 'doc' ? 'A 2024. június 9-i választás hivatalos eredménye' : st.kind === 'sim' ? `A ${fmtDate(st.day, 'hu', true)}-i szimulált választás óta` : 'A kezdőnaphoz nincs betöltött hivatalos eredmény',
    tabs: tabs<Tab>([['ov', 'Áttekintés'], ['set', 'Települések'], ['cty', 'Vármegyék'], ['bp', 'Főváros'], ['rule', 'Szabályok']], tab, (x) => { a.set('tab.local', x); if (x === 'bp') a.lmap?.focusRows(ROWS.map((r, i) => (r.k === 1 ? i : -1)).filter((i) => i >= 0)); }),
    body: tab === 'set' ? (sel >= 0 ? sheet(a, sel) : list(a)) : tab === 'cty' ? counties(a) : tab === 'bp' ? capital(a) : tab === 'rule' ? rules(a) : overview(a) };
}
export type { LocalState };
