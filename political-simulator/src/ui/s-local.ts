/** Önkormányzatok: települések, vármegyék, főváros – a kezdőnapon érvényes hivatalos eredmény (2014, 2019 vagy 2024), a játék szimulált állapota és a hivatalos eredmények archívuma, forrásmegjelöléssel. */
import type { App } from '../app/app.ts';
import type { Page } from './shell.ts';
import type { LocalState, LocalSummary, Nation } from '../world/types.ts';
import { type Child, h, type V } from './vdom.ts';
import { isNarrow } from './layout.ts';
import { sealNote, sealText, townsSealed } from './sealed.ts';
import { btn, dot, empty, field, iconBtn, kv, note, num, pct, sec, select, stat, tabs } from './kit.ts';
import { bars, gradient, rgb, seq, stack, table } from './charts.ts';
import { fold } from './match.ts';
import { govPanel } from './s-career.ts';
import { fmtDate, parseDay, ymd } from '../core/calendar.ts';
import { inYear, ofYear } from '../i18n/hungarian.ts';
import { BLOC_COLOR, BLOC_HU, CHANGES, COUNTIES, COUNTY_OF, DOCS, KIND_HU, LOCAL, ROWS, blocOf, docOf, fullName, holderAt, isMixed, type Change, type Doc, type Settlement } from '../local/data.ts';
import { capitalRule, councilShape, localElectionDay, threshold } from '../local/rules.ts';
import { baseDoc, blocColor, blocName, capitalIsConfirmed, capitalIsDocumented, docTurnout, mayorIsConfirmed, mayorIsDocumented, mayorName, mayorSource, summarize } from '../local/sim.ts';

type Tab = 'ov' | 'set' | 'cty' | 'bp' | 'arch' | 'rule';
export { blocColor, blocName };
const btag = (n: Nation, b: string): V => h('span', { class: 'ptag' }, dot(blocColor(n, b)), blocName(n, b));
/** Eredetjelölés: doc a hivatalos eredmény éve vagy a dokumentált forrás neve (0 = szimulált), year a játékbeli választás éve. */
const origin = (doc: number | string, year: number): V => h('span', { class: `orig ${doc ? 'real' : 'fict'}`, title: doc ? (typeof doc === 'number' ? 'A Nemzeti Választási Iroda hivatalos eredménye' : 'Dokumentált adat, a forrás megjelölésével') : 'A játékban tartott, szimulált választás eredménye' }, doc ? (typeof doc === 'number' ? `dokumentált · NVI ${doc}` : `dokumentált · ${doc}`) : `szimuláció · ${year}`);
/** Egy változás napja olvasható alakban: évre szóló adatnál csak az év. */
const when = (c: Change): string => (c.from.endsWith('-01-01') && c.sure.endsWith('-12-31') ? inYear(+c.from.slice(0, 4)) : fmtDate(parseDay(c.kind === 'vacant' ? c.sure : c.from), 'hu', true));
const SRC_HU = { nvi: 'NVI, időközi választások', wikidata: 'Wikidata' };
/**
 * Egy ismert változás egy mondatban, a forrással. Ha a változás pontos napja a kezdőnaphoz képest bizonytalan (évre szóló adat, vagy a megüresedés
 * napja nem ismert), a részletek nem jelennek meg: a kezdőnap utáni valós esemény (például az utód neve) nem kerülhet az idővonalba.
 */
function changeLine(c: Change, day: number): string {
  const src = SRC_HU[c.src];
  if (parseDay(c.sure) > day) return `A tisztségben a játék kezdőnapja körül változás történt; a pontos napja a betöltött adatokból nem állapítható meg. Forrás: ${src}.`;
  if (c.kind === 'vacant') return `A tisztség megüresedett (${(c.why ?? '').toLowerCase()}); időközi választás napja: ${when(c)}. Forrás: ${src}.`;
  if (c.kind === 'death') return `${when(c)}: a polgármester elhunyt. Forrás: ${src}.`;
  if (c.kind === 'end') return `${when(c)}: a polgármester megbízatása megszűnt. Forrás: ${src}.`;
  if (c.kind === 'succ') return `${when(c)}: új polgármester, ${c.n}. A jelölő szervezete nincs betöltve. Forrás: ${src}.`;
  return `${when(c)}: időközi választás (${(c.why ?? '').toLowerCase()}), megválasztva: ${c.n} (${c.g?.[0] ?? 'független'})${c.share !== undefined ? `, ${pct(c.share / 1000)}` : ''}. Forrás: ${src}.`;
}
const countyName = (m: string): string => (m === '01' ? 'Budapest' : COUNTY_OF.get(m)?.n ?? '');
/** keresőszöveg: a megjelenő név; a kerületeknél a sorszám arab számmal is (például „8. kerület”, „Budapest 08”) */
const FOLDED = ROWS.map((r) => fold(r.k === 1 ? `${fullName(r)} · ${r.n} · ${+r.n.replace(/\D/g, '')}. kerület` : fullName(r)));
/** A játék idővonalának kiinduló hivatalos eredménye. A kezdőnap utáni valós választások nem részei az idővonalnak, ezért az állapotban nem jelennek meg (az archívum fülön külön megnézhetők). */
const base = (a: App): Doc | null => baseDoc(a.w!);
/** Az archívum fülön kiválasztott hivatalos választás. */
const archDoc = (a: App): Doc => docOf(a.v<number>('loc.ay', (base(a) ?? DOCS[DOCS.length - 1]).year));
const isArch = (a: App): boolean => a.v<Tab>('tab.local', 'ov') === 'arch';
const docBloc = (b: string): string => BLOC_HU[b] ?? b, docColor = (b: string): string => BLOC_COLOR[b] ?? '#8d8f96';
const dateOf = (D: Doc): string => fmtDate(D.day, 'hu', true);
/** A következő általános önkormányzati választás napja. */
export function nextLocal(day: number): number { for (let y = ymd(day).y; ; y++) { const d = localElectionDay(y); if (d !== null && d > day) return d; } }
const sorted = (o: Record<string, number>): [string, number][] => Object.entries(o).sort((a, b) => b[1] - a[1]);
const leg = (n: Nation, l: [string, number][], max = 8): V => h('div', { class: 'leg', style: 'margin-top:7px' }, l.slice(0, max).map(([b, k]) => h('span', { key: b }, dot(blocColor(n, b)), `${blocName(n, b)} ${num(k)}`)), l.length > max ? h('span', { key: '_' }, `és további ${l.length - max}`) : null);
const comp = (n: Nation, l: [string, number][], total: number): V => h('div', null, stack(l.map(([b, k]) => [blocName(n, b), blocColor(n, b), k]), total, total / 2), leg(n, l));
const barsOf = (n: Nation, o: Record<string, number>, k = 7): V => { const l = sorted(o).slice(0, k), max = Math.max(1, ...l.map((x) => x[1])); return bars(l.map(([b, v]) => ({ name: blocName(n, b), color: blocColor(n, b), v, val: num(v) })), max); };

/** Rövid jelölőnév táblázatba: országos pártnál a párt neve, helyi szervezetnél a rövidített hivatalos név. */
const gShort = (D: Doc, g: number): string => { const b = D.bloc(g), nm = D.name(g); return b === 'FUGG' ? 'független' : b !== 'CIV' && b !== 'ELL' ? BLOC_HU[b] ?? nm : nm.length > 30 ? nm.slice(0, 28).trimEnd() + '…' : nm; };
const LIST_BLOCS = ((): string[] => { const v: Record<string, number> = {}; for (const c of COUNTIES) for (const [g, k] of c.l) { const b = blocOf(g); if (b !== 'CIV' && b !== 'FUGG') v[b] = (v[b] ?? 0) + k; } return Object.entries(v).sort((a, b) => b[1] - a[1]).map((x) => x[0]); })();
// ---------- térkép ----------
/** A térképi témák: a listás bontás csak a 2024-es hivatalos adatban van meg, a részvétel a kiinduló hivatalos választásé. */
const themesOf = (a: App): [string, string][] => { const D = base(a); return [['mayor', 'Polgármester jelölő szervezete'], ['council', 'A testület legnagyobb csoportja'], ['share', 'A polgármester szavazataránya'], ...(D?.year === 2024 ? [['list', '2024: a legerősebb lista'], ['lshare', '2024: egy lista aránya']] as [string, string][] : []), ...(D ? [['turnout', `${D.year}: részvétel`]] as [string, string][] : []), ['pop', 'Népesség'], ['dens', 'Népsűrűség']]; };
let NONE = '#343b48';
interface Paint { colors: string[]; cat?: [string, string, number][]; scale?: [string, string, string]; note?: string; value: (i: number) => string }
/** Világos felületen a sötétebb jelenti a többet, sötéten a világosabb: a skála a témával fordul. */
let lightRamp = false; const ramp = (t: number): [number, number, number] => seq(lightRamp ? 1 - t : t);
const classes = (v: number[], lo: number, hi: number, log = false): string[] => v.map((x) => { if (!Number.isFinite(x)) return NONE; const t = log ? (Math.log(Math.max(x, lo)) - Math.log(lo)) / (Math.log(hi) - Math.log(lo)) : (x - lo) / (hi - lo); return rgb(ramp(Math.round(Math.max(0, Math.min(1, t)) * 6) / 6)); });
export function localPaint(a: App): Paint {
  lightRamp = a.theme === 'light'; NONE = lightRamp ? '#c6ccd6' : '#343b48';
  if (isArch(a)) { const D = archDoc(a), b = ROWS.map((_, i) => { const r = D.rows[i]; return r?.pm ? D.bloc(r.pm[1]) : ''; }), c: Record<string, number> = {}; for (const x of b) c[x] = (c[x] ?? 0) + 1;
    return { colors: b.map((x) => (x ? docColor(x) : NONE)), cat: sorted(c).map(([k, q]) => [k ? docBloc(k) : 'nincs adat', k ? docColor(k) : NONE, q]), note: `Hivatalos eredmény, ${D.year}: a megválasztott polgármester jelölő szervezete.`, value: (i) => { const r = D.rows[i]; return r?.pm ? `${r.pm[0]} (${gShort(D, r.pm[1])})` : 'nincs adat'; } }; }
  const w = a.w!, n = w.nation, st = w.local!, D = base(a), id0 = a.v<string>('loc.theme', 'mayor'), id = themesOf(a).some(([k]) => k === id0) ? id0 : 'mayor', cnt: Record<string, number> = {}, cat = (b: string[]): Paint['cat'] => { for (const x of b) cnt[x] = (cnt[x] ?? 0) + 1; return sorted(cnt).map(([k, c]) => [k ? blocName(n, k) : 'nincs adat', k ? blocColor(n, k) : NONE, c]); };
  if (id === 'mayor' || id === 'council' || id === 'share') {
    if (townsSealed(a)) return { colors: ROWS.map(() => NONE), note: sealText(), value: () => sealText() };
    if (st.kind === 'none') return { colors: ROWS.map(() => NONE), note: 'A kezdőnaphoz nincs betöltött hivatalos eredmény; a térkép az első, játékban tartott választás után színeződik.', value: () => 'nincs adat' };
    if (id === 'share') { const v = ROWS.map((_, i) => (st.mayor[i] ? st.share[i] / 1000 : NaN)); return { colors: classes(v, 0.3, 1), scale: ['30%', '65%', '100%'], note: 'Száz százalék: egyetlen jelölt indult.', value: (i) => (Number.isFinite(v[i]) ? pct(v[i]) : 'nincs polgármester') }; }
    const b = ROWS.map((r, i) => (id === 'mayor' ? st.mayor[i] ?? '' : st.council[i]?.[0]?.[0] ?? (isMixed(r) ? '' : 'FUGG')));
    return { colors: b.map((x) => (x ? blocColor(n, x) : NONE)), cat: cat(b), value: (i) => (b[i] ? blocName(n, b[i]) : 'nincs adat') };
  }
  if (id === 'list') { const b = ROWS.map((r) => (r.l?.length ? blocOf(r.l.slice().sort((x, y) => y[1] - x[1])[0][0]) : '')); return { colors: b.map((x) => (x ? blocColor(n, x) : NONE)), cat: cat(b), note: 'Vármegyei, Budapesten fővárosi listás szavazatok. A megyei jogú városokban nincs vármegyei listás szavazás.', value: (i) => (b[i] ? `${blocName(n, b[i])} listája` : 'nincs listás szavazás') }; }
  if (id === 'lshare') { const b = a.v<string>('loc.bloc', LIST_BLOCS[0]), v = ROWS.map((r) => (r.l?.length && r.lv ? r.l.reduce((q, [g, k]) => q + (blocOf(g) === b ? k : 0), 0) / r.lv : NaN)), hi = b === LIST_BLOCS[0] ? 0.8 : 0.4; return { colors: classes(v, 0, hi), scale: ['0%', pct(hi / 2, 0), `${pct(hi, 0)} vagy több`], note: 'Vármegyei, Budapesten fővárosi listás szavazatok aránya az érvényes szavazatokból. A megyei jogú városokban nincs vármegyei listás szavazás.', value: (i) => (Number.isFinite(v[i]) ? `${BLOC_HU[b] ?? b}: ${pct(v[i])}` : 'nincs listás szavazás') }; }
  if (id === 'turnout') { const v = ROWS.map((_, i) => { const r = D?.rows[i]; return r?.pm ? r.pm[4] / r.v : NaN; }); return { colors: classes(v, 0.35, 0.9), scale: ['35%', '62%', '90%'], value: (i) => (Number.isFinite(v[i]) ? pct(v[i]) : 'nincs adat') }; }
  if (id === 'pop') { const v = ROWS.map((r) => r.p ?? NaN); return { colors: classes(v, 100, 200000, true), scale: ['100 fő', '4500', '200 ezer'], value: (i) => `${num(v[i])} lakos` }; }
  const v = ROWS.map((r) => (r.p && r.a ? r.p / (r.a / 100) : NaN)); return { colors: classes(v, 8, 3000, true), scale: ['8 fő/km²', '155', '3000'], value: (i) => `${num(v[i], v[i] < 100 ? 1 : 0)} fő/km²` };
}
/** A térkép állapotának hozzáigazítása a játékhoz: színek, kijelölés, buborék. */
export function syncLocalMap(a: App): Paint | null {
  const m = a.lmap, w = a.w; if (!m || !w?.local) return null; const p = localPaint(a), st = w.local, n = w.nation; m.setColors(p.colors); m.select(a.v('loc.sel', -1));
  m.tip = (i) => { const r = ROWS[i]; if (isArch(a)) return [fullName(r), `${KIND_HU[r.k]} · ${countyName(r.m)}`, `${archDoc(a).year}: ${p.value(i)}`]; const nm = st.kind === 'none' ? '' : mayorName(st, i); if (townsSealed(a)) return [fullName(r), `${KIND_HU[r.k]} · ${countyName(r.m)}`, sealText()]; return [fullName(r), `${KIND_HU[r.k]} · ${countyName(r.m)}`, nm ? `Polgármester: ${nm} (${blocName(n, st.mayor[i])})` : 'Polgármester: nincs adat', ...(a.v<string>('loc.theme', 'mayor') === 'mayor' ? [] : [p.value(i)])]; };
  m.onPick = (i) => pickRow(a, i, false); return p;
}
export function pickRow(a: App, i: number, fly = true): void { a.ui['loc.sel'] = i; a.ui['tab.local'] = 'set'; if (a.panel === 'closed') a.panel = 'open'; a.lmap?.select(i); if (fly && i >= 0) a.lmap?.focusRow(i); a.redraw(); }
/** A térkép vezérlői és jelmagyarázata. */
export function localHud(a: App): Child {
  const p = syncLocalMap(a), m = a.lmap; if (!p || !m) return null; const sel = a.v('loc.sel', -1), narrow = isNarrow(), open = a.v('loc.leg', !narrow), th = a.v<string>('loc.theme', 'mayor');
  return [h('div', { class: 'hl', key: 'lhl' }, h('div', { class: 'box' }, h('div', { class: 'fr', style: 'flex-wrap:nowrap;gap:6px' }, isArch(a) ? select(String(archDoc(a).year), DOCS.map((d) => [String(d.year), `Hivatalos eredmény, ${d.year}`] as [string, string]), (v) => a.set('loc.ay', +v), 'Hivatalos választás') : select(themesOf(a).some(([k]) => k === th) ? th : 'mayor', themesOf(a), (v) => a.set('loc.theme', v), 'Térképi téma'), narrow ? iconBtn(open ? 'up' : 'down', open ? 'Jelmagyarázat elrejtése' : 'Jelmagyarázat', () => a.set('loc.leg', !open), open) : null),
    !isArch(a) && base(a)?.year === 2024 && th === 'lshare' && open ? h('div', { style: 'margin-top:8px' }, select(a.v<string>('loc.bloc', LIST_BLOCS[0]), LIST_BLOCS.slice(0, 8).map((b) => [b, BLOC_HU[b] ?? b] as [string, string]), (v) => a.set('loc.bloc', v), 'Lista')) : null,
    open && p.cat ? h('div', { class: 'leg sq' }, p.cat.slice(0, 9).map(([l, c, k]) => h('span', { key: l }, dot(c), `${l} ${num(k)}`))) : null,
    open && p.scale ? h('div', null, h('div', { class: 'grad', style: `background:${gradient(ramp)}` }), h('div', { class: 'gl' }, p.scale.map((x, i) => h('span', { key: i }, x)))) : null, p.note === sealText() ? sealNote() : open && p.note ? h('p', { class: 'note', style: 'max-width:300px' }, p.note) : null)),
    h('div', { class: 'hr', key: 'lhr' }, iconBtn('up', 'Nagyítás', () => m.zoomBy(1.7)), iconBtn('down', 'Kicsinyítés', () => m.zoomBy(1 / 1.7)), iconBtn('expand', 'Egész ország', () => m.home()), sel >= 0 && !narrow ? iconBtn('search', 'A kijelölt település', () => m.focusRow(sel)) : null)];
}

// ---------- panel ----------
function statusBox(a: App): V {
  const w = a.w!, st = w.local!, nx = nextLocal(w.day), left = nx - w.day;
  return h('div', { class: 'stats' }, stat('Állapot', st.kind === 'doc' ? 'hivatalos eredmény' : st.kind === 'sim' ? 'szimuláció' : 'nincs adat', st.kind === 'none' ? 'a kezdőnaphoz' : fmtDate(st.day, 'hu', true)), stat('Település', num(ROWS.length), '23 fővárosi kerülettel'), stat('Következő választás', fmtDate(nx, 'hu', true), left > 730 ? `${num(left / 365.25, 1)} év múlva` : `${num(left)} nap múlva`));
}
/** hány településen ismert változás a kiinduló választás és a játék kezdőnapja között */
const known = (a: App): number => { const D = base(a); if (!D) return 0; let k = 0; ROWS.forEach((_, i) => { if (holderAt(D.year, i, a.w!.start)) k++; }); return k; };
const srcNote = (D: Doc): V => note(`${D.source}. Letöltve: ${D.retrieved}. A településlista, a népesség és a terület: ${LOCAL.population.source} (${LOCAL.population.date}).`);
function overview(a: App): Child {
  const w = a.w!, n = w.nation, st = w.local!, D = base(a);
  if (st.kind === 'none') return [statusBox(a), sec('Miért nincs adat?', h('p', null, `Ez a játék ${inYear(ymd(w.start).y)} indult, az első betöltött hivatalos önkormányzati választás (${dateOf(DOCS[0])}) előtt, illetve olyan mentésből származik, amely még a települési adatok betöltése előtt készült. A későbbi valós eredményeket nem vetítjük vissza a múltba.`), note('Az első, játékban tartott önkormányzati választás után a települések szimulált eredménnyel jelennek meg. A települések határa, népessége és a választókerületek beosztása a 2024-es hivatalos adatból származik.')), rulesBrief(a)];
  const s: LocalSummary = st.kind === 'sim' ? st.log.at(-1)! : summarize(st), cap = st.capital, tot = Object.values(s.mayors).reduce((x, y) => x + y, 0), ct = sorted(s.county), cs = sorted(s.seats), towns = Object.values(s.towns).reduce((x, y) => x + y, 0);
  return [statusBox(a), st.kind === 'sim' ? note(`A játékban tartott választás eredménye szimuláció: nem valós eredmény és nem előrejelzés.${D ? ` A hivatalban maradt, a ${ofYear(D.year)} hivatalos eredmény szerinti polgármesterek neve dokumentált; az újonnan megválasztottak kitalált szereplők.` : ' A megválasztott polgármesterek kitalált szereplők.'}`) : note(`A kiinduló állapot a ${D ? dateOf(D) : ''}-i általános önkormányzati választás hivatalos eredménye (Nemzeti Választási Iroda), a játék kezdőnapjáig ismert polgármester-változásokkal (${num(known(a))} településen; forrás: NVI időközi választások, Wikidata). A változások adata nem teljes: a többi településen sincs kizárva, hogy a kezdőnapon a valóságban már más volt a polgármester; a testületek időközi változásai nincsenek betöltve.`),
    sec(`Polgármesterek jelölő szervezet szerint (${num(tot)})`, barsOf(n, s.mayors), note('Független: jelölő szervezet nélkül indult. Helyi szervezet: nem országos párt jelöltje. Ellenzéki összefogás: több ellenzéki párt közös jelöltje a hivatalos eredményben.')),
    sec(`A ${num(towns)} nagyobb település polgármesterei`, barsOf(n, s.towns), note('A tízezer lakos feletti települések és a fővárosi kerületek, ahol egyéni választókerületek és kompenzációs lista van (a 2024-es besorolás szerint).')),
    sec('Testületi helyek a nagyobb településeken', comp(n, cs, cs.reduce((x, y) => x + y[1], 0))),
    sec('Vármegyei közgyűlések', comp(n, ct, ct.reduce((x, y) => x + y[1], 0)), h('div', { class: 'acts', style: 'margin-top:10px' }, btn('Vármegyék részletesen', () => a.set('tab.local', 'cty'), { small: true }))),
    cap ? sec('Főváros', kv('Főpolgármester', cap.name, h('span', null, btag(n, cap.bloc), ' · ', pct(cap.share / 1000))), kv('Fővárosi Közgyűlés', comp(n, cap.seats, cap.seats.reduce((x, y) => x + y[1], 0))), h('div', { class: 'acts', style: 'margin-top:10px' }, btn('Főváros részletesen', () => a.set('tab.local', 'bp'), { small: true }))) : null,
    st.log.length ? sec('Választások ebben a játékban', table({ head: ['Nap', 'Részvétel', 'Gazdát cserélt szék', 'Legtöbb nagyobb település'], rows: st.log.slice().reverse().map((e) => [fmtDate(e.day, 'hu', true), pct(e.turnout), num(e.flips), sorted(e.towns).slice(0, 2).map(([b, k]) => `${blocName(n, b)} ${k}`).join(', ')]) })) : null,
    sec('Hivatalos eredmények', note('A 2014-es, a 2019-es és a 2024-es választás hivatalos eredménye térképen és táblázatban is megnézhető.'), h('div', { class: 'acts', style: 'margin-top:8px' }, btn('Hivatalos eredmények', () => a.set('tab.local', 'arch'), { small: true }))),
    D ? sec('Forrás', srcNote(D)) : null];
}
function list(a: App): Child {
  const w = a.w!, n = w.nation, st = w.local!, q = a.v('loc.q', ''), m = a.v('loc.m', ''), k = a.v('loc.k', ''), f = fold(q.trim()), hits: number[] = [];
  ROWS.forEach((r, i) => { if ((!m || r.m === m) && (!k || String(r.k) === k) && (!f || FOLDED[i].includes(f))) hits.push(i); }); const dn = /^(\d{1,2})\b/.exec(q.trim())?.[1], exact = (i: number): number => (dn && ROWS[i].k === 1 && +ROWS[i].n.replace(/\D/g, '') === +dn ? 0 : 1); hits.sort((x, y) => exact(x) - exact(y) || (f && FOLDED[x].startsWith(f) ? 0 : 1) - (f && FOLDED[y].startsWith(f) ? 0 : 1) || (ROWS[y].p ?? 0) - (ROWS[x].p ?? 0));
  return [field('Település keresése', q, (v) => a.set('loc.q', v), { ph: 'például Kecskemét', max: 40 }), h('div', { class: 'fr', style: 'margin-bottom:10px' }, select(m, [['', 'Minden vármegye'], ...COUNTIES.map((c) => [c.m, c.m === '01' ? 'Budapest' : c.n] as [string, string])], (v) => { a.set('loc.m', v); if (v) a.lmap?.focusRows(ROWS.map((r, i) => (r.m === v ? i : -1)).filter((i) => i >= 0)); else a.lmap?.home(); }, 'Vármegye'), select(k, [['', 'Minden típus'], ['1', 'Fővárosi kerület'], ['2', 'Megyei jogú város'], ['3', 'Város'], ['4', 'Község']], (v) => a.set('loc.k', v), 'Településtípus')),
    h('p', { class: 'note', style: 'margin:0 0 6px' }, `${num(hits.length)} település, népesség szerint.${hits.length > 80 ? ' Az első 80 látszik; szűkíts kereséssel vagy a térképen kattintva.' : ''}`),
    hits.length ? h('div', { class: 'list' }, hits.slice(0, 80).map((i) => { const r = ROWS[i], b = st.mayor[i]; return h('button', { key: i, type: 'button', class: 'li', onclick: () => pickRow(a, i) }, h('span', { class: 'm' }, h('b', null, fullName(r)), h('small', null, `${KIND_HU[r.k]} · ${countyName(r.m)} · ${num(r.p ?? 0)} lakos`)), b ? h('span', { class: 'ptag', title: 'A polgármester jelölő szervezete' }, dot(blocColor(n, b)), blocName(n, b)) : null); })) : empty('Nincs ilyen település.')];
}
/** A település hivatalos polgármester-választási eredményei a játék kezdőnapjáig (az idővonal múltja). */
function history(a: App, i: number): V | null {
  const w = a.w!, past = DOCS.filter((d) => d.day <= w.start && d.rows[i]), later = DOCS.filter((d) => d.day > w.start); if (!past.length) return null;
  return sec('Korábbi választások (hivatalos eredmény)', table({ head: ['Év', 'Polgármester', 'Jelölő', 'Arány', 'Részvétel'], rows: past.slice().reverse().map((d) => { const r = d.rows[i]!, pm = r.pm; return [String(d.year), pm ? pm[0] : 'nem született eredmény', pm ? gShort(d, pm[1]) : '–', pm ? pct(pm[2] / Math.max(1, pm[3])) : '–', pm ? pct(pm[4] / r.v) : '–']; }) }),
    note(`Forrás: Nemzeti Választási Iroda.${later.length ? ` A játék kezdőnapja utáni valós választás (${later.map((d) => d.year).join(', ')}) nem része ennek az idővonalnak; az Archívum fülön külön megnézhető.` : ''}`));
}
function sheet(a: App, i: number): Child {
  const w = a.w!, n = w.nation, st = w.local!, r: Settlement = ROWS[i], D = base(a), dr = D?.rows[i] ?? null, doc = st.kind === 'doc' && !!D && !!dr, mdoc = !!D && st.kind !== 'none' && mayorIsDocumented(st, i), nm = st.kind === 'none' ? '' : mayorName(st, i), b = st.mayor[i] ?? '', year = st.day ? ymd(st.day).y : 0, km2 = (r.a ?? 0) / 100;
  const msrc = st.kind === 'none' ? '' : mayorSource(st, i), hold = D && st.kind !== 'none' ? holderAt(D.year, i, w.start) : null, G = (g: number): string => (D ? D.name(g) : ''), col = (g: number): string => (D ? docColor(D.bloc(g)) : '#888'), sz = doc ? dr!.s : dr && (dr.s[1] > 0) === isMixed(r) ? dr.s : r.s, body: [string, number][] = st.kind === 'none' ? [] : st.council[i] ?? [['FUGG', sz[0]]], pm = dr?.pm, mixed = doc ? dr!.s[1] > 0 : isMixed(r);
  const dw = dr?.w?.length && dr.s[1] > 0 ? dr.w : null, sw = st.wards[i] ?? [], rb: [number, number][] = dr?.b ?? [[0, sz[0]]];
  return [h('div', { class: 'acts', style: 'margin-bottom:10px' }, btn('Vissza a listához', () => { a.ui['loc.sel'] = -1; a.lmap?.select(-1); a.redraw(); }, { small: true, ico: 'left' }), btn('Mutasd a térképen', () => a.lmap?.focusRow(i), { small: true, ico: 'search' })),
    h('h3', { style: 'font-size:calc(19px*var(--ts));margin:0 0 2px' }, fullName(r)), h('p', { class: 'note', style: 'margin:0 0 10px' }, `${KIND_HU[r.k]} · ${countyName(r.m)}`),
    h('div', { class: 'stats' }, stat('Népesség', num(r.p ?? 0), 'KSH, 2024. január 1.'), stat('Terület', `${num(km2, km2 < 100 ? 1 : 0)} km²`, km2 ? `${num((r.p ?? 0) / km2, 0)} fő/km²` : undefined), stat('Választópolgár', num(dr?.v ?? r.v), D && dr ? dateOf(D) : '2024. június 9.')),
    !D ? note('A népesség és a választópolgárok száma 2024-es hivatalos adat: a játék kezdőnapjára vonatkozó települési adat nincs betöltve.') : D.year !== 2024 ? note(`A népesség és a terület 2024-es adat (KSH); a választópolgárok száma a ${ofYear(D.year)} választás névjegyzékéből való.${dr ? '' : ` A ${ofYear(D.year)} hivatalos eredményben ez a település nem szerepel önállóan.`}`) : null,
    sec('Polgármester', nm ? [kv(nm, btag(n, b), origin(msrc === 'doc' ? D!.year : msrc === 'by' ? 'NVI, időközi választás' : msrc === 'wd' ? 'Wikidata' : 0, st.since[i])),
      kv(mdoc ? 'Első megválasztása a betöltött adatokban' : 'Hivatalban', mdoc ? String(st.since[i]) : `${st.since[i]} óta`, mdoc ? (msrc === 'by' ? 'időközi választás' : msrc === 'wd' ? 'a hivatalba lépés éve a Wikidata szerint' : st.since[i] <= DOCS[0].year ? 'a 2014 előtti megbízatásokról nincs betöltött adat' : 'általános választás') : 'kitalált szereplő, a játékban megválasztva'),
      st.share[i] ? kv('Szavazataránya', pct(st.share[i] / 1000), doc && pm && msrc === 'doc' ? `${num(pm[2])} szavazat a ${num(pm[3])} érvényesből` : st.kind === 'sim' && mdoc ? `a ${year}. évi szimulált választáson` : undefined) : null,
      doc && pm && msrc === 'doc' ? [kv('Jelöltek száma', String(pm[5])), pm[6] !== undefined && pm[7] !== undefined ? kv('Második helyezett jelölője', h('span', { class: 'ptag' }, dot(col(pm[6])), G(pm[6])), `${num(pm[7])} szavazat`) : null, kv('Részvétel', pct(pm[4] / dr!.v), `${num(pm[4])} megjelent`)] : null,
      mdoc ? kv('A játék kezdőnapján hivatalban', mayorIsConfirmed(st, i) ? 'adattal igazolt' : 'nincs ellenőrizve', msrc === 'by' ? 'időközi választás hivatalos eredménye' : msrc === 'wd' ? 'a Wikidata szerint' : mayorIsConfirmed(st, i) ? 'a Wikidata szerint a ciklusban végig hivatalban volt' : 'az időközi választások adata nem teljes') : null,
      mdoc && pm && msrc === 'doc' ? note(`A ${ofYear(D!.year)} általános választás győztese; jelölő szervezete: ${G(pm[1])}.${mayorIsConfirmed(st, i) ? '' : ' Arról nincs adat, hogy a játék kezdőnapjáig történt-e változás (lemondás, haláleset, időközi választás).'}`) : null]
      : empty(st.kind === 'none' ? 'A kezdőnaphoz nincs betöltött adat.' : D && !dr ? `A ${ofYear(D.year)} hivatalos eredményben a település nem szerepel önállóan.` : hold && !hold.e && st.kind === 'doc' ? `A ${ofYear(D!.year)} választás után a tisztségben változás történt; a játék kezdőnapján hivatalban lévő polgármester személye a betöltött adatokból nem állapítható meg.` : `A ${D ? D.year : ''}. évi általános választáson itt nem született polgármesteri eredmény.`),
      hold && (st.kind === 'doc' || msrc === 'by' || msrc === 'wd') ? [h('p', { class: 'note', style: 'margin:10px 0 4px' }, `Ismert változások a ${ofYear(D!.year)} választás és a játék kezdőnapja között:`), h('ul', { style: 'margin:0;padding-left:18px;display:grid;gap:4px;font-size:var(--fs-n)' }, [...new Set([...hold.past].sort((x, y) => parseDay(x.sure) - parseDay(y.sure)).map((c) => changeLine(c, w.start)))].map((t, k) => h('li', { key: k }, t)))] : null),
    sec('Képviselő-testület', kv('Létszám', `${sz[0]} képviselő és a polgármester`, mixed && sz[1] > 0 ? `${sz[1]} egyéni választókerület, ${sz[2]} kompenzációs hely` : 'egyéni listás választás'),
      st.kind === 'none' ? empty('Nincs adat.') : doc ? [h('div', { style: 'margin:10px 0 4px' }, stack(rb.map(([g, k]) => [G(g), col(g), k]), sz[0])), h('div', { class: 'list' }, rb.map(([g, k]) => h('div', { class: 'kv wrap', key: g }, h('span', null, dot(col(g)), G(g)), h('b', null, `${k} hely`)))), h('p', { style: 'margin-top:6px' }, origin(D!.year, 0))] : [h('div', { style: 'margin:10px 0 4px' }, comp(n, body, sz[0])), h('p', { style: 'margin-top:6px' }, origin(0, year)), note('A szimulált testületben a helyi szervezetek egy csoportként szerepelnek.')]),
    mixed && st.kind !== 'none' && (doc ? !!dw : sw.length > 0) ? sec('Egyéni választókerületek', table(doc ? { head: ['Kerület', 'Győztes jelölője', 'Szavazat', 'Második'], rows: dw!.map((x, j) => [`${j + 1}.`, x && x.w !== null ? gShort(D!, x.w) : 'nincs eredmény', x?.c[0] ? num(x.c[0][1]) : '–', x?.c[1] ? `${gShort(D!, x.c[1][0])} ${num(x.c[1][1])}` : '–']) } : D && dw && dw.length === sw.length ? { head: ['Kerület', 'Győztes', `${inYear(D.year)} nyert`], rows: sw.map((x, j) => [`${j + 1}.`, blocName(n, x), dw[j] && dw[j]!.w !== null ? gShort(D, dw[j]!.w!) : '–']) } : { head: ['Kerület', 'Győztes'], rows: sw.map((x, j) => [`${j + 1}.`, blocName(n, x)]) }), note('A kerületek határa nincs a térképen: az NVI a szavazókörök címjegyzékét teszi közzé, kerülethatárt nem.')) : null,
    D && mixed && dr?.x?.length ? sec(`Kompenzációs listák ${inYear(D.year)}`, table({ head: ['Lista', 'Töredékszavazat', 'Mandátum'], rows: dr.x.map(([g, v, k, o]) => [gShort(D, g) + (o > 1 ? ` (${pct(threshold(o), 0)}-os küszöb)` : ''), v ? num(v) : '–', String(k)]) }), note(`A küszöb az összes töredékszavazat 5 százaléka, két szervezet közös listájánál 10, háromnál vagy többnél 15. A kiosztás 1–3–5–7… osztósorral történik.${D.year === 2019 ? ' A 2019-es forrás a töredékszavazatokat nem, csak a megszerzett mandátumokat közli.' : ''}`)) : null,
    D?.year === 2024 && r.l?.length ? sec(r.m === '01' ? 'Fővárosi listás szavazatok itt, 2024' : 'Vármegyei listás szavazatok itt, 2024', bars(r.l.slice().sort((x, y) => y[1] - x[1]).slice(0, 7).map(([g, v]) => ({ name: G(g), color: col(g), v: v / (r.lv || 1), val: pct(v / (r.lv || 1)) })), Math.max(0.4, ...r.l.map((x) => x[1] / (r.lv || 1)))), note(`${num(r.lv ?? 0)} érvényes szavazat.`)) : null,
    history(a, i),
    sec('Következő választás', kv('Általános önkormányzati választás', fmtDate(nextLocal(w.day), 'hu', true)), kv('A lakosságszám szerinti testület', `${councilShape(r.p ?? 0).size} fő`, 'a KSH 2024-es lakónépességével számolva; a törvény a lakcímnyilvántartást használja')),
    govPanel(a, i)];
}
function counties(a: App): Child {
  const w = a.w!, n = w.nation, st = w.local!, open = a.v('loc.cty', ''), D = base(a), doc = st.kind === 'doc' && !!D;
  if (st.kind === 'none') return [empty('A kezdőnaphoz nincs betöltött közgyűlési összetétel.'), rulesBrief(a)];
  return [note('Hiányzó modul: a vármegyei közgyűlések döntéseit (területfejlesztés, vármegyei programok) a játék még nem modellezi, mert a hatásköröket rögzítő törvény szövegét a fejlesztéskor nem tudtuk megnyitni. A közgyűlések összetétele a választási modellből következik.'), note(doc ? `A vármegyei közgyűlések összetétele a ${ofYear(D!.year)} hivatalos eredmény szerint. A megyei jogú városok lakói nem szavaznak a vármegyei listákra.` : 'A vármegyei közgyűlések összetétele a játékban tartott, szimulált választás szerint.'),
    h('div', { class: 'list' }, COUNTIES.filter((c) => c.m !== '01').map((c) => { const l = st.counties[c.m] ?? [], on = open === c.m, dc = D?.counties[c.m], size = l.reduce((x, y) => x + y[1], 0) || c.s; return h('div', { key: c.m, style: 'padding:10px 0;border-bottom:1px solid var(--ln)' },
      h('button', { type: 'button', class: 'li', style: 'border:0;padding:0 0 6px', 'aria-expanded': on ? 'true' : 'false', onclick: () => { a.set('loc.cty', on ? '' : c.m); if (!on) a.lmap?.focusRows(ROWS.map((r, i) => (r.m === c.m ? i : -1)).filter((i) => i >= 0)); } }, h('span', { class: 'm' }, h('b', null, c.n), h('small', null, `${size} tagú közgyűlés · legnagyobb: ${l[0] ? blocName(n, l[0][0]) : '–'}`))),
      stack(l.map(([b, k]) => [blocName(n, b), blocColor(n, b), k]), size, size / 2),
      on ? h('div', { style: 'margin-top:8px' }, leg(n, l), doc && dc ? [table({ head: ['Lista', 'Szavazat', 'Arány', 'Mandátum'], rows: dc.l.map(([g, v, k]) => [D!.name(g), num(v), pct(v / dc.valid), String(k)]) }), note(`Részvétel: ${pct(dc.cast / dc.v)}. A mandátumokat a d'Hondt-módszer osztja ki az 5, közös listánál 10, illetve 15 százalékot elért listák között.`)] : null, h('div', { class: 'acts', style: 'margin-top:8px' }, btn('Települései', () => { a.ui['loc.m'] = c.m; a.ui['loc.sel'] = -1; a.set('tab.local', 'set'); }, { small: true }))) : null); }))];
}
/** A Fővárosi Közgyűlés hivatalos összetétele: 2024-ben listás szavazatok, 2014-ben és 2019-ben a tagság jogcíme szerint. */
function assembly(D: Doc): V {
  const c = D.counties['01'], P = D.capital;
  if (!P) return table({ head: ['Lista', 'Szavazat', 'Arány', 'Mandátum'], rows: c.l.map(([g, v, k]) => [D.name(g), num(v), pct(v / c.valid), String(k)]) });
  const ids = [...new Set([P.top, ...P.mayors.map((x) => x[0]), ...P.comp.map((x) => x[0])])], tot = (g: number): number => (g === P.top ? 1 : 0) + (P.mayors.find((x) => x[0] === g)?.[1] ?? 0) + (P.comp.find((x) => x[0] === g)?.[2] ?? 0);
  return table({ head: ['Jelölő szervezet', 'Főpolgármester', 'Kerületi polgármester', 'Kompenzációs lista', 'Összesen'], rows: ids.sort((x, y) => tot(y) - tot(x)).map((g) => { const cm = P.comp.find((x) => x[0] === g); return [gShort(D, g), g === P.top ? '1' : '–', String(P.mayors.find((x) => x[0] === g)?.[1] ?? '–'), cm ? (cm[1] ? `${cm[2]} (${num(cm[1])} töredékszavazat)` : String(cm[2])) : '–', String(tot(g))]; }) });
}
const RULE_NOTE = { list: 'A közgyűlés a főpolgármesterből és 32, fővárosi listán választott tagból áll; a helyeket az 5 százalékot elért listák között a d\'Hondt-módszer osztja ki.', mayors: 'A közgyűlés tagja a főpolgármester, a 23 kerületi polgármester és 9, kompenzációs listáról bejutó képviselő (a 2014 és 2019 közötti szabály); a kompenzációs helyeket a töredékszavazatok alapján a d\'Hondt-módszer osztja ki.' };
function capital(a: App): Child {
  const w = a.w!, n = w.nation, st = w.local!, cap = st.capital, D = base(a), doc = st.kind === 'doc' && !!D, rule = capitalRule(st.day || w.day), bp = ROWS.map((r, i) => [r, i] as const).filter(([r]) => r.k === 1);
  if (!cap) return [empty('A kezdőnaphoz nincs betöltött fővárosi eredmény.'), rulesBrief(a)];
  return [sec('Főpolgármester', kv(cap.name, btag(n, cap.bloc), origin(D && capitalIsDocumented(st) ? D.year : 0, cap.since)), kv('Szavazataránya', pct(cap.share / 1000)), kv(D && capitalIsDocumented(st) ? 'Első megválasztása a betöltött adatokban' : 'Hivatalban', D && capitalIsDocumented(st) ? String(cap.since) : `${cap.since} óta`, D && capitalIsDocumented(st) ? (capitalIsConfirmed(st) ? 'a Wikidata szerint a ciklusban végig hivatalban volt' : undefined) : 'kitalált szereplő, a játékban megválasztva'),
      doc ? [table({ head: ['Jelölt', 'Jelölő', 'Szavazat', 'Arány'], rows: D!.bp.c.map(([nm, g, v]) => [nm, gShort(D!, g), num(v), pct(v / D!.bp.valid, 2)]) }), note(`Részvétel: ${pct(D!.bp.cast / D!.bp.v)}. Forrás: Nemzeti Választási Iroda.`)] : null),
    sec('Fővárosi Közgyűlés', comp(n, cap.seats, cap.seats.reduce((x, y) => x + y[1], 0)), note(RULE_NOTE[rule]), doc ? assembly(D!) : null),
    govPanel(a, -1),
    sec('A 23 kerület', h('div', { class: 'list' }, bp.map(([r, i]) => h('button', { key: i, type: 'button', class: 'li', onclick: () => pickRow(a, i) }, h('span', { class: 'm' }, h('b', null, fullName(r)), h('small', null, `${mayorName(st, i) || 'nincs adat'} · ${num(r.p ?? 0)} lakos`)), st.mayor[i] ? btag(n, st.mayor[i]) : null))))];
}
/** A hivatalos eredmények archívuma: a három betöltött általános választás, a játék állapotától függetlenül. */
function archive(a: App): Child {
  const w = a.w!, D = archDoc(a), future = D.day > w.start, pmB: Record<string, number> = {}, big: Record<string, number> = {}, cty: Record<string, number> = {}; let n = 0;
  D.rows.forEach((r, i) => { if (r?.pm) { const b = D.bloc(r.pm[1]); pmB[b] = (pmB[b] ?? 0) + 1; n++; if (isMixed(ROWS[i])) big[b] = (big[b] ?? 0) + 1; } });
  for (const c of COUNTIES) if (c.m !== '01') for (const [g, , k] of D.counties[c.m]?.l ?? []) if (k) cty[D.bloc(g)] = (cty[D.bloc(g)] ?? 0) + k;
  const bar = (o: Record<string, number>, k = 7): V => { const l = sorted(o).slice(0, k), max = Math.max(1, ...l.map((x) => x[1])); return bars(l.map(([b, v]) => ({ name: docBloc(b), color: docColor(b), v, val: num(v) })), max); };
  const cities = ROWS.map((r, i) => [r, i] as const).filter(([r]) => r.k === 2), cs = sorted(cty), bpc = D.counties['01'], rule = capitalRule(D.day);
  return [h('div', { class: 'fr', style: 'margin-bottom:10px' }, select(String(D.year), DOCS.map((d) => [String(d.year), `${d.year} · ${dateOf(d)}`] as [string, string]), (v) => a.set('loc.ay', +v), 'Hivatalos választás')),
    note(future ? `Valós, hivatalos eredmény. Ez a választás a játék kezdőnapja (${fmtDate(w.start, 'hu', true)}) után volt, ezért ennek a játéknak az idővonalában nem történt meg: itt csak összehasonlításul látható, a játék állapotát nem befolyásolja.` : 'Valós, hivatalos eredmény (Nemzeti Választási Iroda). A térkép a megválasztott polgármesterek jelölő szervezetét mutatja.'),
    h('div', { class: 'stats' }, stat('Részvétel', pct(docTurnout(D.year)), 'a polgármester-választások jegyzőkönyveiből'), stat('Megválasztott polgármester', num(n), `${num(D.rows.filter((r) => r).length)} településen`), stat('Főpolgármester', D.bp.c[0][0], `${gShort(D, D.bp.c[0][1])} · ${pct(D.bp.c[0][2] / D.bp.valid)}`)),
    sec(`Polgármesterek jelölő szervezet szerint (${num(n)})`, bar(pmB), note('Független: jelölő szervezet nélkül indult. Helyi szervezet: nem országos párt jelöltje. Ellenzéki összefogás: több ellenzéki párt közös jelöltje. A besorolás csak a jelölő szervezetek hivatalos nevén alapul.')),
    sec('A nagyobb települések és a kerületek polgármesterei', bar(big)),
    sec('Megyei jogú városok', table({ head: ['Város', 'Polgármester', 'Jelölő', 'Arány'], rows: cities.map(([r, i]) => { const pm = D.rows[i]?.pm; return [h('button', { type: 'button', class: 'lnk', onclick: () => a.lmap?.focusRow(i) }, fullName(r)), pm ? pm[0] : '–', pm ? gShort(D, pm[1]) : '–', pm ? pct(pm[2] / Math.max(1, pm[3])) : '–']; }) })),
    sec('Vármegyei közgyűlések', h('div', null, stack(cs.map(([b, k]) => [docBloc(b), docColor(b), k]), cs.reduce((x, y) => x + y[1], 0)), h('div', { class: 'leg', style: 'margin-top:7px' }, cs.map(([b, k]) => h('span', { key: b }, dot(docColor(b)), `${docBloc(b)} ${k}`)))),
      table({ head: ['Vármegye', 'Hely', 'Mandátumot szerzett listák'], rows: COUNTIES.filter((c) => c.m !== '01').map((c) => { const dc = D.counties[c.m]; return [c.n, String(dc?.s ?? '–'), (dc?.l ?? []).filter((x) => x[2] > 0).map(([g, , k]) => `${gShort(D, g)} ${k}`).join(', ')]; }) })),
    sec('Főváros', table({ head: ['Főpolgármester-jelölt', 'Jelölő', 'Szavazat', 'Arány'], rows: D.bp.c.map(([nm, g, v]) => [nm, gShort(D, g), num(v), pct(v / D.bp.valid, 2)]) }), note(`Részvétel: ${pct(D.bp.cast / D.bp.v)}.`),
      h('div', { style: 'margin:10px 0 4px' }, stack(bpc.l.filter((x) => x[2] > 0).map(([g, , k]) => [gShort(D, g), docColor(D.bloc(g)), k]), bpc.s, bpc.s / 2)), assembly(D), note(`Fővárosi Közgyűlés: ${D.capital ? `${bpc.s} tag a főpolgármesterrel együtt` : `${bpc.s} listás hely és a főpolgármester`}. ${RULE_NOTE[rule]}`)),
    sec('Változások a választás után', note(`${num(new Set(CHANGES.changes.filter((c) => c.y === D.year).map((c) => c.m + c.t)).size)} településről ismert, hogy a ${ofYear(D.year)} választás után megváltozott a polgármester személye vagy megüresedett a tisztség (időközi választás, haláleset, lemondás). ${CHANGES.note}`), note(`Források: ${CHANGES.sources.map((x) => `${x.name} (${x.covers})`).join('; ')}. Letöltve: ${CHANGES.retrieved}.`)),
    sec('Forrás és teljesség', srcNote(D), D.missing.length ? note(`A mai településlistából a ${ofYear(D.year)} hivatalos eredményben nem szerepel önállóan: ${D.missing.join(', ')}.`) : null, D.notes.length ? note(D.notes.join(' ')) : null)];
}
function rulesBrief(a: App): V {
  const w = a.w!, rule = capitalRule(nextLocal(w.day));
  return sec('A következő választás szabályai', kv('Időpont', fmtDate(nextLocal(w.day), 'hu', true), nextLocal(w.day) >= parseDay('2024-06-09') ? 'az európai parlamenti választással egy napon' : 'október második vasárnapja'), kv('Megbízatás', '5 év'), kv('Polgármester', 'egy forduló, a legtöbb szavazat nyer'), kv('Tízezer lakosig', 'egyéni lista: a legtöbb szavazatot kapott 2, 4, 6 vagy 8 jelölt'), kv('Tízezer lakos felett', 'egyéni választókerületek és kompenzációs lista'), kv('Vármegyei közgyűlés', 'listás választás, d\'Hondt-módszer'), kv('Fővárosi Közgyűlés', rule === 'list' ? 'főpolgármester és 32 listás hely' : 'főpolgármester, 23 kerületi polgármester, 9 kompenzációs hely'));
}
function rules(a: App): Child {
  return [rulesBrief(a),
    sec('A testület létszáma', table({ head: ['Lakosság', 'Egyéni', 'Lista', 'Összesen'], rows: [['100 főig', '2', '–', '2'], ['1000 főig', '4', '–', '4'], ['5000 főig', '6', '–', '6'], ['10 000 főig', '8', '–', '8'], ['25 000 főig', '8', '3', '11'], ['50 000 főig', '10', '4', '14'], ['75 000 főig', '12', '5', '17'], ['100 000 főig', '14', '6', '20'], ['100 000 fő felett', '+1 minden 10 ezer után', '+1 minden 25 ezer után', '']] }), note('A polgármester a testület tagja, a táblázat nélküle számol. Forrás: 2010. évi L. törvény a helyi önkormányzati képviselők és polgármesterek választásáról.')),
    sec('Mi ellenőrzött?', note('A hivatalos szavazatszámokból újraszámolva megegyezik a hivatalos eredménnyel: 2014-ben, 2019-ben és 2024-ben mind a 19 vármegyei közgyűlés mandátumkiosztása; 2014-ben és 2024-ben a települési kompenzációs listák kiosztása; 2014-ben a fővárosi kompenzációs lista (d\'Hondt-módszer), 2024-ben a fővárosi lista. A 2019-es forrás a töredékszavazatokat nem közli, ezért ott a kompenzációs kiosztás nem számolható újra. A testületi létszámok a KSH lakónépességével a küszöbök közelében eltérhetnek, mert a törvény a lakcímnyilvántartás adatát használja.')),
    sec('A szimuláció feltevései', h('ul', { style: 'margin:0;padding-left:18px;display:grid;gap:5px' }, ['A pártok helyi erejét a játék országos modellje adja választókerületenként; a település eltérése a játék kezdőnapján érvényes hivatalos eredmény szavazatszerkezetéből származik. A kezdőnap utáni valós eredményeket a szimuláció nem használja.', 'A hivatalban lévő polgármester előnnyel indul, amely a megbízatások számával csökken; leköszönésének esélye idővel nő.', 'Az azonos oldalon álló pártok szavazóinak egy része a tábor legerősebb jelöltjére szavaz.', 'A több párt közös jelöltjeként megválasztott vagy megszűnt párthoz tartozó tisztségviselő a játékban személyes jelöltként indul újra.', 'A helyi szervezetek ereje a kiinduló hivatalos kerületi eredményekhez igazodik; az új polgármesterek kitalált szereplők.', 'Az időközi választáson megválasztott polgármester, akinek a jelölő szervezete nincs betöltve, a játékban független jelöltként indul újra.', 'A testületek mérete és a választókerületek száma a kiinduló hivatalos választásé marad: a települések népességének változását a játék még nem követi.'].map((x, i) => h('li', { key: i }, x))), note('Ezek modellfeltevések, nem tények. A szimulált eredmény nem előrejelzés.')),
    sec('Ami még hiányzik', h('ul', { style: 'margin:0;padding-left:18px;display:grid;gap:5px' }, ['Kezdőpont közvetlenül a 2014-es vagy a 2019-es önkormányzati választás napján (most a 2018-as és a 2022-es kezdőpont indul ezekből az állapotokból).', 'A 2014 előtti választások eredménye.', 'A választókerületek határa a térképen.', 'A 2014 és 2025 közötti időközi választások hivatalos eredménye (az NVI jelenlegi oldala csak a 2025 decembere óta tartottakat adja meg; a korábbi polgármester-váltások közül csak a Wikidatán rögzítettek szerepelnek), a testületek időközi változásai.', 'Időközi választások a játékban, a polgármester és a testület közötti viszony, feloszlatás.', 'Települési költségvetés, helyi döntések, helyi események, helyi politikai pálya a játékosnak.', 'Nemzetiségi önkormányzatok.'].map((x, i) => h('li', { key: i }, x))))];
}
export function local(a: App): Page {
  const w = a.w!, st = w.local; if (w.nation.id !== 'HUN' || !st) return { title: 'Önkormányzatok', body: empty('A települési szintű önkormányzati modul egyelőre Magyarországra készült el. Más országokban a helyi választás a régiók szintjén szerepel.') };
  const tab = a.v<Tab>('tab.local', 'ov'), sel = a.v('loc.sel', -1), D = base(a);
  return { title: 'Önkormányzatok', sub: tab === 'arch' ? `Hivatalos eredmény: ${dateOf(archDoc(a))}` : st.kind === 'doc' && D ? `A ${dateOf(D)}-i választás hivatalos eredménye` : st.kind === 'sim' ? `A ${fmtDate(st.day, 'hu', true)}-i szimulált választás óta` : 'A kezdőnaphoz nincs betöltött hivatalos eredmény',
    tabs: tabs<Tab>([['ov', 'Áttekintés'], ['set', 'Települések'], ['cty', 'Vármegyék'], ['bp', 'Főváros'], ['arch', 'Archívum'], ['rule', 'Szabályok']], tab, (x) => { a.set('tab.local', x); if (x === 'bp') a.lmap?.focusRows(ROWS.map((r, i) => (r.k === 1 ? i : -1)).filter((i) => i >= 0)); }),
    body: tab === 'set' ? (sel >= 0 ? sheet(a, sel) : list(a)) : tab === 'cty' ? counties(a) : tab === 'bp' ? capital(a) : tab === 'arch' ? archive(a) : tab === 'rule' ? rules(a) : overview(a) };
}
export type { LocalState };
