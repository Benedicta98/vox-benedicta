/**
 * A fiktív város homokozó-vezérlői: a nyolc `sb-fic-…` parancs egy-egy összecsukható szakaszban azon a lapon, amelynek az adatát átírja. Csak homokozó módban látszanak. Minden parancs az `App.us` úton megy;
 * az elutasítás oka értesítésként és a szakaszban is olvasható. A csúszkák határai a parancs határai (fiction-cmd.ts: BOX); ha eltérnének, a parancs elutasítása akkor is érvényesül.
 */
import type { App } from '../app/app.ts';
import { ENTRY_COST } from '../usa/fiction-data.ts';
import type { FicCommand } from '../usa/fiction-cmd.ts';
import * as F from '../usa/fiction-view.ts';
import { btn, field, note, num, select, slider } from './kit.ts';
import { part } from './s-usa-bits.ts';
import { sure, up } from './s-usa-fic-kit.ts';
import { ficBox, minCapital, nameWhy } from './s-usa-fic-logic.ts';
import { type Child, h, type V } from './vdom.ts';

/** Parancs küldése: siker esetén `done` értesítés, elutasításkor az ok a szakaszban (`id`) is ott marad a következő próbáig. */
export function send(a: App, id: string, c: FicCommand, done: string | (() => string)): boolean { const no = a.us(c); a.ui['fic.no'] = no === null ? null : { id, t: no }; if (no === null) a.toast(typeof done === 'string' ? done : done()); a.redraw(); return no === null; }
/** A szakasz legutóbbi elutasításának oka. */
export function why(a: App, id: string): V | null { const e = a.v<{ id: string; t: string } | null>('fic.no', null); return e && e.id === id ? h('p', { class: 'ficerr', role: 'alert', key: 'err' }, e.t) : null; }
/** Nagykorú lakók választólistája; `at`: csak a helyben élők. */
export const adults = (a: App, none: string, at?: 'town'): [string, string][] => [['', none], ...F.residents(a.w!, { group: 'adult', ...(at ? { at } : {}) })!.rows.map((r): [string, string] => [r.who.i, `${r.who.n}, ${r.who.age} éves`])];
const DONE = 'A település módosítva.';
const box = (a: App, id: string, title: string, f: () => Child): V | null => (ficBox(a.w!) ? h('div', { class: 'ficbx', key: 'bx-' + id }, part(a, 'fic.bx.' + id, `Homokozó: ${title}`, () => [f(), why(a, id)])) : null);
const acts = (...c: Child[]): V => h('div', { class: 'acts' }, c);
const money = (v: number): string => `${num(v)} ezer dollár`;
const fld = (l: string, c: Child): V => h('div', { class: 'fld' }, h('small', null, l), c);

export const boxSeat = (a: App): V | null => box(a, 'seat', 'tisztség betöltése', () => {
  const L = F.offices(a.w!)!.rows, of = a.v<string>('bx.of', L[0].of), r = a.v<string>('bx.r', ''), A = adults(a, 'Válassz nagykorú lakót', 'town'); return [h('div', { class: 'uzff' }, fld('Tisztség', select(of, L.map((x): [string, string] => [x.of, `${up(x.hu)}${x.who ? ` (most: ${x.who.n})` : ''}`]), (v) => a.set('bx.of', v), 'Tisztség')), fld('Lakó', select(r, A, (v) => a.set('bx.r', v), 'Lakó'))), acts(btn('Beültetés a tisztségbe', () => send(a, 'seat', { c: 'sb-fic-seat', of: of as 'FM', r }, DONE), { off: !r }))];
});
export const boxTax = (a: App): V | null => box(a, 'tax', 'ingatlanadó', () => { const v = a.v('bx.tax', Math.round(F.budget(a.w!)!.rows[0].v * 1e4) / 100); return [slider('Ingatlanadó kulcsa', v, 0.1, 6, 0.05, (x) => a.set('bx.tax', x), (x) => `${num(x, 2)}%`), acts(btn('Kulcs beállítása', () => send(a, 'tax', { c: 'sb-fic-tax', v: v / 100 }, DONE)))]; });
export const boxShare = (a: App): V | null => box(a, 'share', 'kiadási arányok', () => {
  const A = F.budget(a.w!)!.areas, whole = (L: number[]): number[] => { const x = L.map((q) => Math.round(q * 100)); x[0] += 100 - x.reduce((s, q) => s + q, 0); return x; }, v = a.v<number[]>('bx.share', whole(A.map((q) => q.share.v))), sum = v.reduce((s, x) => s + x, 0);
  return [A.map((q, i) => slider(up(q.hu), v[i], 2, 90, 1, (x) => a.set('bx.share', v.map((y, k) => (k === i ? x : y))), (x) => `${num(x)}%`, { key: q.hu })), h('p', { class: sum === 100 ? 'note' : 'ficerr', role: 'status' }, `Összesen ${num(sum)}%${sum === 100 ? '.' : '; a négy aránynak pontosan 100%-ot kell kiadnia.'}`), acts(btn('Arányok beállítása', () => send(a, 'share', { c: 'sb-fic-share', v: v.map((x) => x / 100) }, DONE), { off: sum !== 100 }))];
});
export const boxSchool = (a: App): V | null => box(a, 'school', 'az iskolák helyi pénze', () => { const v = a.v('bx.school', Math.round((F.schools(a.w!)!.rows[0]?.levy.v ?? 1) * 100)); return [slider('Helyi iskolaadó a nyitó szinthez képest', v, 30, 300, 5, (x) => a.set('bx.school', x), (x) => `${num(x)}%`), acts(btn('Iskolaadó beállítása', () => send(a, 'school', { c: 'sb-fic-school', v: v / 100 }, DONE)))]; });
export const boxPermit = (a: App): V | null => box(a, 'permit', 'építési engedélyek', () => { const v = a.v('bx.permit', Math.round(F.budget(a.w!)!.rules[0].v * 100)); return [slider('Engedélyek a szokásoshoz képest', v, 60, 140, 5, (x) => a.set('bx.permit', x), (x) => `${num(x)}%`), acts(btn('Engedélyek beállítása', () => send(a, 'permit', { c: 'sb-fic-permit', v: v / 100 }, DONE)))]; });
export const boxWealth = (a: App): V | null => box(a, 'wealth', 'családi vagyon', () => {
  const R = F.residents(a.w!)!, has = new Set(R.rows.flatMap((r) => ('kid' in r || !r.fam ? [] : [r.fam.v]))), G = R.groups.filter((g) => has.has(g.n)), fam = a.v<string>('bx.h', G[0]?.h ?? ''), v = a.v<string>('bx.hv', ''), n = Number(v.replace(/[\s.]/g, '').replace(',', '.'));
  return [h('div', { class: 'uzff' }, fld('Család', select(fam, G.map((g): [string, string] => [g.h, g.n]), (x) => a.set('bx.h', x), 'Család')), h('div', { class: 'fld' }, field('A nagykorú tagok együttes vagyona, ezer dollár', v, (x) => a.set('bx.hv', x), { max: 12, ph: 'például 2500' }))), acts(btn('Vagyon beállítása', () => send(a, 'wealth', { c: 'sb-fic-wealth', h: fam, v: n }, DONE), { off: !v.trim() || !Number.isFinite(n) })), note('Az összeg a család névvel követett, nagykorú tagjai között a mostani arányukban oszlik meg.')];
});
export const boxTie = (a: App): V | null => box(a, 'tie', 'két lakó kapcsolata', () => {
  const A = adults(a, 'Válassz lakót'), p = a.v<string>('bx.ta', ''), q = a.v<string>('bx.tb', ''), v = a.v('bx.tv', 0.5); return [h('div', { class: 'uzff' }, fld('Egyik lakó', select(p, A, (x) => a.set('bx.ta', x), 'Egyik lakó')), fld('Másik lakó', select(q, A, (x) => a.set('bx.tb', x), 'Másik lakó'))), slider('A kapcsolat erőssége (−1 ellenséges, 1 szoros)', v, -1, 1, 0.05, (x) => a.set('bx.tv', x), (x) => num(x, 2)), acts(btn('Kapcsolat beállítása', () => send(a, 'tie', { c: 'sb-fic-tie', a: p, b: q, v: Math.round(v * 100) / 100 }, DONE), { off: !p || !q })), note('Csak két nagykorú lakó között állítható.')];
});
export const boxFirmNew = (a: App): V | null => box(a, 'firm', 'új cég', () => {
  const S = F.firms(a.w!)!.sectors, s = Number(a.v('bx.fs', '2')), n = a.v<string>('bx.fn', ''), r = a.v<string>('bx.fr', ''), lo = minCapital(s), k = Math.max(lo, a.v('bx.fk', ENTRY_COST[s])), bad = nameWhy(a.w!, n);
  return [h('div', { class: 'uzff' }, fld('Ágazat', select(String(s), S.map((x, i): [string, string] => [String(i), up(x.hu)]), (v) => { a.ui['bx.fk'] = ENTRY_COST[+v]; a.set('bx.fs', v); }, 'Ágazat')), fld('Tulajdonos', select(r, adults(a, 'külső tulajdonos'), (v) => a.set('bx.fr', v), 'Tulajdonos'))), field('A cég neve (üresen hagyva a modell ad nevet)', n, (v) => a.set('bx.fn', v), { max: 40 }), bad ? h('p', { class: 'ficerr', role: 'alert' }, bad) : null, slider('Saját tőke', k, lo, 20 * ENTRY_COST[s], 5, (v) => a.set('bx.fk', v), money),
    acts(btn('Cég létrehozása', () => send(a, 'firm', { c: 'sb-fic-firm', do: 'new', s: s as 0, k, ...(n.trim() ? { n: n.trim() } : {}), ...(r ? { r } : {}) }, DONE), { off: !!bad }))];
});
export const boxFirmEdit = (a: App, f: F.FirmRowView): V | null => box(a, 'f' + f.b, 'a cég átírása', () => {
  const id = 'f' + f.b, r = a.v<string>('bx.g' + f.b, ''), e = ENTRY_COST[Math.max(0, F.firms(a.w!)!.sectors.findIndex((x) => x.hu === f.sector.t))], lo = e / 10, k = a.v('bx.k' + f.b, Math.round(Math.max(lo, f.k.v)));
  return [slider('A cég tőkéje', k, lo, 40 * e, Math.max(1, e / 50), (v) => a.set('bx.k' + f.b, v), money), acts(btn('Tőke beállítása', () => send(a, id, { c: 'sb-fic-firm', do: 'cap', b: f.b, k }, DONE))), fld('Új tulajdonos', select(r, adults(a, 'Válassz nagykorú lakót'), (v) => a.set('bx.g' + f.b, v), 'Új tulajdonos')), acts(btn('Átadás az új tulajdonosnak', () => send(a, id, { c: 'sb-fic-firm', do: 'give', b: f.b, r }, DONE), { off: !r })),
    acts(sure(a, 'close' + f.b, 'Cég megszüntetése', 'A cég végleg megszűnik. Biztosan?', () => send(a, id, { c: 'sb-fic-firm', do: 'close', b: f.b }, DONE)))];
});
