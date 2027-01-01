/**
 * A Térkép, a Tagállamok, a Helyi, az Intézmények, a Napló és az Adatok fül közös elemei (a képernyő általános elemei: s-usa-kit.ts): értékek kiírása mértékegység szerint, adatsorok az eredetükkel,
 * tisztségsorok, okok, széttartó és halmozott sávok, lapozó. Ha egy csoport minden értékének azonos az eredete, egyetlen közös jelölés mondja ki; különben minden sor a sajátját viseli.
 * A pártszín csak adatjel: mindig a párt neve vagy betűjele mellett áll. A pártonkívüli tisztség, a független és a hiányzó adat jele semleges.
 */
import type { App } from '../app/app.ts';
import { fmtDate, ymd } from '../core/calendar.ts';
import * as US from '../usa/view.ts';
import { nameT } from '../usa/view.ts';
import type { OfficeBrief, OfficeRow, PartyTag, Row, SeatCount, Val, VBasis } from '../usa/view.ts';
import { esc, hover } from './charts.ts';
import { btn, note, num, pct } from './kit.ts';
import { badge, goUs, hbadge, NODATA_HU as NODATA, noParty, pbg, pcol, person, ptg, titled, topOf, vbadge } from './s-usa-kit.ts';
import { type Child, h, type V } from './vdom.ts';

export { NODATA, topOf };
// ---------------------------------------------------------------- értékek
export type AnyVal = Pick<Val<number | string>, 'v' | 'b' | 'g' | 'y' | 'src' | 'note'>;
const B_HU: Readonly<Record<VBasis, string>> = { doc: 'dokumentált', est: 'modellbecslés', asm: 'modellfeltevés', sim: 'szimuláció', none: NODATA };
export const basisHu = (b: VBasis): string => B_HU[b];
/** Az eredet jele a sűrű táblázatokban; a kulcsa mindig ott áll a táblázat mellett. */
export const B_ABBR: Readonly<Record<VBasis, string>> = { doc: 'd', est: 'b', asm: 'f', sim: 'sz', none: '' };
export const B_KEY = 'd: dokumentált, b: modellbecslés, f: modellfeltevés, sz: szimuláció';
const signed = (s: string, x: number): string => (x > 0 && /[1-9]/.test(s) ? '+' : '') + s;
/** Az előjelesen kiírandó mutatók kulcsai (eltérések és egyenlegek). */
const SIGNED: ReadonlySet<string> = new Set(['g', 'u', 'mig', 'bal', 'growth']);
export const dayL = (d: number): string => fmtDate(d, 'hu');
export const dayS = (d: number): string => fmtDate(d, 'hu', true).replace(/ /g, '\u00a0');
export const year = (d: number): number => ymd(d).y;
/** Pénzösszeg millió dollárból. */
const mUsd = (v: number): string => (Math.abs(v) >= 1e6 ? `${num(v / 1e6, 2)} billió dollár` : Math.abs(v) >= 1000 ? `${num(v / 1000, 1)} milliárd dollár` : `${num(v)} millió dollár`);
/** Egy szám kiírása a mértékegysége szerint; `k`: a mutató kulcsa (előjel, tizedesek). */
export function fmt(v: number, unit: string, k = ''): string {
  const sg = (s: string): string => (SIGNED.has(k) ? signed(s, v) : s);
  switch (unit) {
    case 'arány': return sg(k === 'u' ? `${num(v * 100, 1)} százalékpont` : pct(v, k === 'og' || k === 'fg' ? 2 : 1));
    case 'arány/év': return sg(`${num(v * 100, 1)} százalékpont/év`);
    case 'GDP-arány': return `${pct(v)} (GDP)`;
    case 'fő': case 'darab': case 'hely': return num(v);
    case 'fő/km²': return `${num(v, v < 10 ? 1 : 0)} fő/km²`;
    case 'dollár': return `${num(v)} dollár`; case 'dollár/hó': return `${num(v)} dollár/hó`; case 'millió dollár': return mUsd(v);
    case 'év': return `${num(v, Number.isInteger(v) ? 0 : 1)} év`; case 'pont': return `${num(v)}/100`; case 'ezrelék/év': return sg(`${num(v, 1)}‰/év`);
    case 'skála 0–1': return `${num(v, 2)} (0–1)`; case 'skála −1…+1': return `${signed(num(v, 2), v)} (−1…+1)`; case 'különbség': return signed(`${num(v * 100, 1)} pont`, v);
    default: return num(v, Number.isInteger(v) ? 0 : 2);
  }
}
/** Egy érték szövege; hiányzó adatnál a kötelező felirat. */
export const txt = (x: Val<number> | Val<string>, unit = '', k = ''): string => (x.v === null ? NODATA : typeof x.v === 'string' ? x.v : fmt(x.v, unit, k));
/** Pártállás: melyik tömb felé, hány ponttal (a szín helyett mindig a párt betűjele áll). */
export const leanText = (v: number, top: readonly [PartyTag, PartyTag]): string => (Math.abs(v) < 0.0005 ? 'kiegyenlített' : `${top[v >= 0 ? 0 : 1].s} +${num(Math.abs(v) * 100, 1)}`);
export const leanVal = (x: Val, top: readonly [PartyTag, PartyTag]): string => (x.v === null ? NODATA : leanText(x.v, top));
/** A források megnevezése rámutatáskor (mind olvasható az Adatok fülön is). */
export const srcHint = (x: AnyVal): string | undefined => (x.src ?? []).map((id) => { const s = US.sourceInfo(id); return s ? `${s.pub}: ${s.title}` : ''; }).filter(Boolean).join('; ') || undefined;
const same = (L: readonly AnyVal[]): AnyVal | null => (L.length > 1 && L.every((x) => x.b === L[0].b && x.g === L[0].g && x.y === L[0].y) ? L[0] : null);
/** A csoport közös jelölése a szakaszcímhez, vagy `null`, ha soronként kell jelölni. */
export const groupBadge = (L: readonly AnyVal[]): V | null => { const c = same(L); return c ? vbadge(c) : null; };
/** Szakasz: cím a közös jelöléssel, alatta az adatsorok. */
export type RowT = { k: string; hu: string; unit: string; x: Val | Val<string>; t?: Child };
/** Adatsorok: név, érték, eredet. Azonos eredetnél egyetlen közös jelölés áll fölöttük. A megjegyzések egyszer, a sorok alatt olvashatók. */
export function rowsV(L: readonly (Row | RowT)[], head = true): Child {
  if (!L.length) return note(NODATA); const c = same(L.map((r) => r.x)), ns = [...new Set(L.map((r) => r.x.note ?? '').filter(Boolean))];
  return [c && head ? h('p', { class: 'uza' }, 'Minden sor: ', vbadge(c)) : null, L.map((r) => h('div', { class: 'kv wrap uzk', key: r.k, title: srcHint(r.x) }, h('span', null, r.hu), h('b', null, r.x.v === null ? null : ('t' in r && r.t) || txt(r.x as Val, r.unit, r.k.replace(/^now\./, '')), c && r.x.v !== null ? null : h('small', null, vbadge(r.x))))), ns.map((n) => h('p', { class: 'note', key: n }, n))];
}
/** Egyetlen adatsor. */
export const row1 = (hu: string, x: Val | Val<string>, unit = '', t?: Child): V => h('div', { class: 'kv wrap uzk', title: srcHint(x) }, h('span', null, hu), h('b', null, x.v === null ? null : t ?? txt(x as Val, unit), h('small', null, vbadge(x))));
/** Számolt vagy szabályból következő adat sora (nap, darabszám), megnevezett eredettel. */
export const rowT = (hu: Child, v: Child, b?: Child): V => h('div', { class: 'kv wrap uzk' }, h('span', null, hu), h('b', null, v, b ? h('small', null, b) : null));
/** Szakasz a címe mellett álló jelöléssel. */
export const usec = (key: string, title: Child, b: Child, ...c: Child[]): V => h('section', { class: 'sec', key: 's-' + key }, h('h3', null, titled(title, b)), c);

// ---------------------------------------------------------------- pártok, tisztségek
/** A pártonkívüli testület két becsült irányának (`A`, `B`) semleges jele: a felirat mondja ki, a szín nem sugall pártot. */
const blocs: Readonly<Record<string, string>> = { A: '#6f7785', B: '#a9afba', '-': '#b9bcc2', '!': '#b9bcc2' };
export const party = (a: App, p: PartyTag, short = false): V => [ptg(a, blocs[p.id] ? { ...p, col: blocs[p.id] } : p, short)].map((v) => (p.end ? h('span', { class: 'uzp' }, v, ' (megszűnt)') : v))[0];
export const partyCol = (a: App, p: PartyTag): string => pcol(a, blocs[p.id] ?? p.col);
/** A párt jelének háttere (kisebb pártnál csíkozott). */
export const partyBg = (a: App, p: PartyTag): string => pbg(a, blocs[p.id] ? { ...p, col: blocs[p.id] } : p);
/** A betűjelek kulcsa a táblázatok fölött. */
export function partyKey(a: App, L: readonly PartyTag[]): V { const m = new Map(L.map((p) => [p.id, p])); return h('div', { class: 'leg sq uzl' }, [...m.values()].map((p) => h('span', { key: p.id }, h('i', { class: 'dot', style: `background:${partyBg(a, p)}` }), `${p.s}: ${nameT(p)}`))); }
/** Egy tisztség sora: megnevezés, betöltő, párt, eredet, megbízatás, a rá váró megválasztott. */
export function officeLi(a: App, o: OfficeBrief | OfficeRow, title = o.title): V {
  const f = 'term' in o ? o : null, L: string[] = [], nx = f?.next, rep = !!nx && nx.h.id === o.h.id && !!nx.h.tag;
  if (o.act) L.push('ideiglenes megbízás'); if (o.since && o.h.id) L.push(o.yr ? `hivatalban ${year(o.since)} óta` : `hivatalban ${dayS(o.since)} óta`); if (o.vac && !o.h.id) L.push(`betöltetlen ${dayS(o.vac)} óta`);
  if (f?.until && o.h.tag) L.push(`a megbízatás vége: ${dayS(f.until)}`); if (f?.nextEl) L.push(`következő választás: ${dayS(f.nextEl)}`);
  return h('div', { class: 'li uzo', key: o.of }, h('div', { class: 'm' }, h('small', null, title), h('b', null, o.h.tag ? person(a, o.h) : o.h.id ? badge('none') : h('span', { class: 'dimt' }, 'betöltetlen'), ' ', o.h.tag ? hbadge(o.hb) : null),
    L.length ? h('small', null, L.join(' · ')) : null, o.cu || o.origin ? h('small', null, [o.cu ? `áramlat: ${o.cu}` : '', o.origin ?? ''].filter(Boolean).join(' · '), ' ', badge('sim')) : null,
    noParty(o) ? h('small', null, noParty(o)) : null,
    f?.race ? h('small', null, h('button', { type: 'button', class: 'plk', onclick: () => goUs(a, 'elect', { 'usa.el': 'race', 'usa.race': f.race }) }, 'A folyamatban lévő verseny')) : null,
    nx ? h('small', { class: 'uzx' }, rep ? `Új megbízatása ${dayS(nx.d)} napján kezdődik ` : ['Megválasztott utód: ', nx.h.tag ? person(a, nx.h) : 'a neve nincs dokumentálva', ', ', nx.p.id === '?' ? null : [party(a, nx.p), ', '], `hivatalba lép: ${dayS(nx.d)} `], hbadge(nx.hb === 'none' ? 'pend' : nx.hb)) : null),
    o.p.id === '?' || (!o.h.id && !o.p.id) ? null : h('div', { class: 'e uze' }, party(a, o.p), o.pb !== 'none' && o.p.id !== '~' ? h('small', null, badge(o.pb)) : null));
}
/** Okok és következmények egy sor alatt. */
export const why = (w: readonly string[], fx: readonly string[] = []): Child => (w.length || fx.length ? h('small', { class: 'why' }, w.map((x, i) => h('span', { key: 'w' + i }, 'Ok: ', x)), fx.map((x, i) => h('span', { key: 'f' + i }, 'Következmény: ', x))) : null);

// ---------------------------------------------------------------- sávok
/** Széttartó sávok közös középvonallal: a két pólus a két nagy párt, minden sor végén a kiírt érték betűjellel. */
export function divBars(a: App, L: readonly { k: string; hu: string; x: Val }[], top: readonly [PartyTag, PartyTag], m = Math.max(0.1, ...L.map((r) => Math.abs(r.x.v ?? 0)))): V {
  return h('div', { class: 'uzd', role: 'img', 'aria-label': L.map((r) => `${r.hu}: ${leanVal(r.x, top)}`).join(', ') }, L.map((r) => { const v = r.x.v ?? 0, p = top[v >= 0 ? 0 : 1];
    return h('div', { key: r.k, class: 'r', ...hover(() => `<b>${esc(r.hu)}</b>${esc(leanVal(r.x, top))}<br>${esc(basisHu(r.x.b))}`) }, h('span', null, r.hu), h('span', { class: 'tr' }, r.x.v === null ? null : h('i', { class: v >= 0 ? 'l' : 'g', style: `width:${((Math.abs(v) / m) * 50).toFixed(1)}%;background:${partyBg(a, p)}` })), h('b', null, leanVal(r.x, top))); }));
}
/** Állások 0 és 1 közötti skálán: soronként egy név, a két vég felirata és legfeljebb három jel (tele kör, üres kör, vonás). A jelek alakja is különbözik, a szín nem hordoz jelentést. */
export type MarkKind = 'full' | 'ring' | 'bar';
export function scaleRows(L: readonly { k: string; hu: string; lo: string; hi: string; m: readonly { n: string; x: Val; kind: MarkKind }[]; sub?: Child }[]): V {
  return h('div', { class: 'uzr' }, L.map((r) => h('div', { key: r.k, class: 'r', ...hover(() => `<b>${esc(r.hu)}</b>` + r.m.map((q) => `<div>${esc(q.n)}<b>${q.x.v === null ? '–' : num(q.x.v, 2)}</b></div>`).join('')) }, h('div', { class: 'hd' }, h('b', null, r.hu), h('span', null, r.m.map((q) => (q.x.v === null ? '–' : num(q.x.v, 2))).join(' / '))),
    h('div', { class: 'trk', role: 'img', 'aria-label': `${r.hu}: ${r.m.map((q) => `${q.n} ${q.x.v === null ? NODATA : num(q.x.v, 2)}`).join(', ')}` }, r.m.map((q) => (q.x.v === null ? null : h('i', { key: q.n, class: 'mk ' + q.kind, style: `left:${(Math.max(0, Math.min(1, q.x.v)) * 100).toFixed(1)}%` })))), h('div', { class: 'gl' }, h('span', null, r.lo), h('span', null, r.hi)), r.sub ? h('small', null, r.sub) : null)));
}
/** Oszlopok egyenlő közű időpontokhoz; csak a legnagyobb, az első és az utolsó értéket írja ki, a többi rámutatásra és a táblázatban olvasható. */
export function columns(L: readonly { k: string; v: number }[], unit: string): V {
  const m = Math.max(1, ...L.map((x) => x.v)), top = L.findIndex((x) => x.v === m), n = L.length;
  return h('div', { class: 'uzcl', role: 'img', 'aria-label': `${L[0]?.k}: ${L[0]?.v}, ${L[n - 1]?.k}: ${L[n - 1]?.v}${unit}; legtöbb: ${m} (${L[top]?.k})` }, L.map((x, i) => h('div', { key: x.k, ...hover(() => `<b>${esc(x.k)}</b>${num(x.v)}${esc(unit)}`) }, h('span', null, h('b', null, i === 0 || i === n - 1 || i === top ? num(x.v) : ''), h('i', { style: `height:${((x.v / m) * 130).toFixed(0)}px` })), h('small', null, i % 5 === 0 || i === n - 1 ? x.k : ''))));
}
/** A skálajelek kulcsa. */
export const markKey = (L: readonly [MarkKind, string][]): V => h('div', { class: 'leg uzl uzm' }, L.map(([k, n]) => h('span', { key: n }, h('i', { class: 'mk ' + k }), n)));
/** Helyek megoszlása egy sávban, alatta a nevek és a darabszámok (a szín sosem áll név nélkül). */
export function seatBar(a: App, by: readonly SeatCount[], vac = 0): V {
  const N = by.reduce((s, r) => s + r.n, 0) + vac; if (!N) return badge('none');
  return h('div', { class: 'uzs' }, h('div', { class: 'stack', role: 'img', 'aria-label': by.map((r) => `${nameT(r.p)}: ${r.n}`).join(', ') + (vac ? `, betöltetlen: ${vac}` : '') }, by.map((r) => h('i', { key: r.p.id, style: `flex:${r.n};background:${partyBg(a, r.p)}`, ...hover(() => `${esc(nameT(r.p))}<b>${num(r.n)}</b>`) })), vac ? h('i', { key: '-', class: 'vac', style: `flex:${vac}`, ...hover(() => `betöltetlen<b>${vac}</b>`) }) : null),
    h('div', { class: 'leg sq uzl' }, by.map((r) => h('span', { key: r.p.id }, h('i', { class: 'dot', style: `background:${partyBg(a, r.p)}` }), `${nameT(r.p)}: ${num(r.n)}`)), vac ? h('span', { key: '-' }, h('i', { class: 'dot vac' }), `betöltetlen: ${vac}`) : null));
}
/** Arányok vízszintes sávokkal (név, sáv, érték). */
export const shares = (L: readonly { k: string; n: Child; v: number; val: string; col?: string; tip?: string }[], max = Math.max(0.01, ...L.map((r) => r.v))): V => h('div', { class: 'bars uzb' }, L.map((r) => h('div', { class: 'b', key: r.k, ...(r.tip ? hover(() => r.tip!) : {}) }, h('span', { class: 'nm' }, r.n), h('span', { class: 'tr' }, h('i', { style: `width:${Math.max(0.6, (r.v / max) * 100).toFixed(1)}%;background:${r.col ?? 'var(--fill)'}` })), h('b', null, r.val))));

// ---------------------------------------------------------------- vezérlők
/** Lapozó: a látható tartomány és a két irány. A kezdősor a `k` felületi kulcsban él. */
export const pager = (a: App, k: string, from: number, n: number, total: number, step: number): V | null => (total <= step ? null : h('div', { class: 'uzg', key: 'pg' + k }, btn('Előző', () => a.set(k, Math.max(0, from - step)), { kind: 'ghost', off: from <= 0 }), h('span', null, `${num(from + 1)}–${num(from + n)} / ${num(total)}`), btn('Következő', () => a.set(k, from + step), { kind: 'ghost', off: from + n >= total })));
/** Egy lista lapja: `step` sor és a lapozó. */
export function pageOf<T>(a: App, id: string, L: readonly T[], step: number, f: (x: T, i: number) => Child): Child {
  const k = 'usa.p.' + id, at = Math.min(a.v(k, 0), Math.max(0, L.length - 1)), from = at - (at % step), S = L.slice(from, from + step); return [S.map((x, i) => f(x, from + i)), pager(a, k, from, S.length, L.length, step)];
}
/** Összecsukható szakasz; a tartalma csak nyitva készül el. */
export function part(a: App, id: string, title: Child, f: () => Child, open0 = false, b?: Child): V {
  const k = 'usa.o.' + id, open = a.v(k, open0); return h('section', { class: 'sec uzf', key: 'fo-' + id }, h('button', { type: 'button', 'aria-expanded': open ? 'true' : 'false', onclick: () => a.set(k, !open) }, h('span', null, titled(title, b)), h('i', { 'aria-hidden': 'true' }, open ? '−' : '+')), open ? h('div', { class: 'uzc' }, f()) : null);
}
/** Tagállam szerinti legördülő lista elemei magyar névsorban. */
let ST: [string, string][] | null = null;
export const stateOpts = (all: string): [string, string][] => [['', all], ...(ST ??= Array.from({ length: 56 }, (_, i) => [String(i), US.stateName(i)] as [string, string]).sort((x, y) => x[1].localeCompare(y[1], 'hu')))];
