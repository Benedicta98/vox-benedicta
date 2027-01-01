/**
 * A fiktív város képernyőinek közös elemei (src/usa/fiction-view.ts értékeihez): eredetjelvények, adatsorok, lakók, pártok, cégek és tisztségek jelölése, krónikasorok, évi grafikon, megerősítő gomb.
 * A modul lapjain a település jelvénye minden lap tetején áll; a lapokon kívüli listák a nevek után külön jelölést tesznek (s-usa-kit.ts: person, ptg, nameT). Az amerikai képernyő közös elemei: s-usa-kit.ts, s-usa-bits.ts.
 */
import type { App } from '../app/app.ts';
import { dayOf } from '../core/calendar.ts';
import type { ChronicleRow, FirmRef, Mark, NearRow, Office, Party, QuarterRow, Series, Src, Val, Who } from '../usa/fiction-view.ts';
import { SRC_HU } from '../usa/fiction-view.ts';
import type { PartyTag } from '../usa/view.ts';
import { lineChart, table } from './charts.ts';
import { btn, note, num } from './kit.ts';
import { pageOf } from './s-usa-bits.ts';
import { fig, goUs, pbg, ptg } from './s-usa-kit.ts';
import { type Child, h, type V } from './vdom.ts';

export const TAB = 'fic';
/** A fiktív város egy alfülének megnyitása (`sub`), további felületi állapottal. */
export const goFic = (a: App, sub: string, ui: Record<string, unknown> = {}): void => goUs(a, TAB, { 'fic.tab': sub, ...ui });
export const goRes = (a: App, i: string): void => goFic(a, 'res', { 'fic.who': i });

// ---------------------------------------------------------------- eredet
const CLS: Readonly<Record<Src, string>> = { series: 'fict', cast: 'fict', assumption: 'asm', simulated: 'sim', documented: 'doc', estimated: 'est' };
/** Eredetjelvény; a részletes indok rámutatásra és (`provs`) a szakasz alján olvasható. */
export const sb = (s: Src, p: string = SRC_HU[s], extra = ''): V => h('span', { class: `ub ${CLS[s]}`, title: p }, SRC_HU[s] + (extra ? ` · ${extra}` : ''));
type AnyVal = Val<number> | Val<string>;
export const vb = (v: Pick<AnyVal, 's' | 'p'>): V => sb(v.s, v.p, /semleges érték/.test(v.p) ? 'semleges' : '');
/** Két összetartozó érték (például tulajdonos és hányad) jelvényei; azonos eredetnél egyetlen jelvény. */
export const vb2 = (x: AnyVal, y: AnyVal): Child => (x.s === y.s && x.p === y.p ? vb(x) : [vb(x), ' ', vb(y)]);
/** A csoport közös jelvénye, ha minden értéké azonos; különben `null`, és minden sor a sajátját viseli. */
export const one = (L: readonly AnyVal[]): V | null => (L.length && L.every((v) => v.s === L[0].s && v.p === L[0].p) ? vb(L[0]) : null);
/** A jelvénynél részletesebb indokok egyszer, a szakasz alján. */
export const provs = (L: readonly Pick<AnyVal, 's' | 'p'>[]): Child => [...new Set(L.filter((v) => v.p !== SRC_HU[v.s]).map((v) => v.p))].map((p) => h('p', { class: 'note', key: p }, up(p) + '.'));
/** Nagy kezdőbetű mondat vagy sor elején. */
export const up = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
/** Adatsorok: felirat, érték, eredet; azonos eredetnél egyetlen közös jelvény áll fölöttük. */
export function rows(L: readonly AnyVal[], o: { head?: boolean; sub?: (v: AnyVal) => Child } = {}): Child {
  const c = L.length > 1 ? one(L) : null; return [c && o.head !== false ? h('p', { class: 'uza', key: 'hd' }, 'Minden sor: ', c) : null, L.map((v, i) => h('div', { class: 'kv wrap uzk', key: v.hu + i }, h('span', null, v.hu), h('b', null, v.t, c ? null : h('small', null, vb(v)), o.sub ? o.sub(v) : null)))];
}
/** Egyetlen sor tetszőleges tartalommal. */
export const line = (hu: Child, v: Child, b?: Child): V => h('div', { class: 'kv wrap uzk' }, h('span', null, hu), h('b', null, v, b ? h('small', null, b) : null));

// ---------------------------------------------------------------- lakók, pártok, cégek, tisztségek
/** Lakó hivatkozása a lapjára; a 18 év alattit az életkora jelöli, a krónikából ismert, de már törölt lakó puszta szöveg. */
export function who(a: App, x: Who): V {
  const link = !x.gone || x.ini !== ''; return h('span', { class: 'pr' }, link ? h('button', { type: 'button', class: 'plk', onclick: () => goRes(a, x.i) }, x.n) : h('span', { class: 'dimt' }, x.n), x.kid ? h('span', { class: 'ub' }, '18 év alatti') : null, x.gone && link ? h('span', { class: 'ub' }, 'archívum') : null, a.w!.us!.x!.fiction!.me === x.i ? h('span', { class: 'ub me' }, 'te') : null);
}
export const whos = (a: App, L: readonly Who[], none = '–'): Child => (L.length ? h('span', { class: 'ficws' }, L.map((x) => h('span', { key: x.i }, who(a, x)))) : none);
/** A modul pártjelölése az amerikai képernyőkével azonos alakban (színjel, név, `fiktív` jelvény, kisebb pártnál csíkozás). */
export const tag = (a: App, p: Party): PartyTag => ({ id: p.id, n: p.n, s: p.ab, col: p.col, ...(p.fic ? { fic: 1 as const } : {}), ...(a.w!.us!.env.top.includes(p.id) ? { big: 1 as const } : {}) });
export const party = (a: App, p: Party): V => ptg(a, tag(a, p));
export const partyBg = (a: App, p: Party): string => pbg(a, tag(a, p));
export const firm = (a: App, f: FirmRef): V => (f.gone ? h('span', null, f.n, ' ', h('span', { class: 'ub' }, 'megszűnt')) : h('button', { type: 'button', class: 'plk', onclick: () => goFic(a, 'eco', { 'fic.eco': 'firms', 'fic.firm': f.b }) }, f.n));
export const offices = (L: readonly Office[]): string => L.map((o) => o.hu).join(', ');
/** Kezdőbetűs jel: a modul senkiről nem mutat arcképet. */
export const ini = (x: Who): V => h('span', { class: 'av', 'aria-hidden': 'true' }, x.ini || '?');

// ---------------------------------------------------------------- krónika
export function chronLi(a: App, r: ChronicleRow, i = 0): V {
  return h('div', { class: 'li uzlg', key: `${r.d}|${r.k}|${i}` }, h('div', { class: 'm' }, h('small', null, `${r.date} · ${r.kind} `, h('span', { class: `ub ${r.user ? 'me' : 'sim'}` }, r.src)), h('b', null, r.t), r.why.length ? h('small', { class: 'why' }, r.why.map((x, k) => h('span', { key: k }, 'Ok: ', x))) : null,
    r.who.length || r.firms.length ? h('div', { class: 'uzrf' }, r.who.map((x) => h('span', { key: x.i }, who(a, x))), r.firms.filter((f) => !f.gone).map((f) => h('span', { key: f.b }, firm(a, f)))) : null));
}
export const chron = (a: App, id: string, L: readonly ChronicleRow[], none = 'A krónikában most nincs ilyen bejegyzés.'): Child => (L.length ? h('div', { class: 'list' }, pageOf(a, 'fic.c.' + id, L, 10, (r, i) => chronLi(a, r, i))) : note(none));

// ---------------------------------------------------------------- évi grafikon
/** Egy évi sor vonaldiagramja és táblázata. A függőleges vonal a kezdőnap: előtte szimulált előtörténet áll. */
export function yearFig(a: App, id: string, s: Series): Child {
  const P = s.pts, k = s.fmt === 'pct' ? 100 : 1, dg = s.k === 'tau' ? 2 : s.fmt === 'pct' ? 1 : s.fmt === 'num' ? 2 : 0, unit = s.fmt === 'pct' ? '%' : '', show = (v: number): string => num(v * k, dg) + unit; if (!P.length) return note(`${s.hu}: még nincs évi adat.`);
  if (P.length < 2) return line(`${s.hu} (${s.unit}), ${P[0][0]}`, s.last, sb(s.s, s.p));
  const from = dayOf(P[0][0], 1, 1), last = P[P.length - 1][0], mark = s.pre > P[0][0] && s.pre < last; /* a vonal csak akkor esik a rajzra, ha a kezdőnap két évi pont közé jut */
  return fig(a, 'fic.' + id, [`${s.hu} (${s.unit}) `, sb(s.s, s.p)], { chart: lineChart({ series: [{ name: s.hu, color: 'var(--fill)', v: P.map((p) => p[1]) }], from, unit, scale: k, dg, fine: true, step: (dayOf(last, 1, 1) - from) / (P.length - 1), h: 150, ...(mark ? { marks: [{ day: dayOf(s.pre, 1, 1), label: 'kezdőnap' }] } : {}) }),
    table: () => ({ head: ['Január 1.', s.hu], rows: [...P].reverse().map((p) => [p[0] <= s.pre ? `${p[0]} (előtörténet)` : String(p[0]), show(p[1])]) }), note: [`Január 1-jei értékek; a legutóbbi (${last}): ${s.last}.`, mark ? ' A függőleges vonal a kezdőnap; előtte szimulált előtörténet.' : P[0][0] < s.pre ? ` A ${s.pre}. évi értékkel bezárólag szimulált előtörténet.` : ''] });
}

// ---------------------------------------------------------------- közös táblázatok
/** Negyedek táblázata; az értékek eredete oszloponként a fejléc alatt áll. */
export function quarterTable(L: readonly QuarterRow[]): Child {
  return [table({ head: ['Negyed', 'Lakosok aránya', 'Népesség', 'Jövedelmi szorzó', 'Saját lakásban', 'Lakásár'], rows: L.map((q) => [q.n.t, q.share.t, q.pop.t, q.inc.t, q.own.t, q.price.t]) }), L[0] ? h('p', { class: 'uza' }, 'Lakosok aránya, jövedelmi szorzó: ', vb(L[0].inc), ' Népesség, saját lakás, ár: ', vb(L[0].pop), ' Név: ', vb(L[0].n)) : null, note('A lakásár az országos jövedelmi szinthez viszonyított mutató.')];
}
export function nearTable(L: readonly NearRow[]): Child {
  return [table({ head: ['Település', 'Távolság', 'Népesség', 'Lakásár', 'Ingatlanadó'], rows: L.map((q) => [q.n.t, q.km.t, q.pop.t, q.price.t, q.tax.t]) }), L[0] ? h('p', { class: 'uza' }, 'Név: ', vb(L[0].n), ' Távolság: ', vb(L[0].km), ' A többi oszlop: ', vb(L[0].pop)) : null, provs(L.flatMap((q) => [q.n, q.km]))];
}

// ---------------------------------------------------------------- vezérlők
/** Kétlépéses gomb visszavonhatatlan lépéshez: az első megnyomás rákérdez. */
export function sure(a: App, id: string, label: string, ask: string, f: () => void, off = false): Child {
  const k = 'fic.sure', on = a.v<string>(k, '') === id; return on ? [h('span', { class: 'ficask', key: 'q' }, ask), btn('Igen', () => { a.ui[k] = ''; f(); a.redraw(); }, { kind: 'danger', key: 'y' }), btn('Mégse', () => a.set(k, ''), { kind: 'ghost', key: 'n' })] : btn(label, () => a.set(k, id), { off, key: 'a' });
}
/** Nem végrehajtható lépés: a neve és a motor oka. */
export const refused = (hu: Child, why: string, k: string): V => h('div', { class: 'li ficno', key: k }, h('div', { class: 'm' }, h('span', null, hu), h('small', null, why)));
/** A lap fejléce: a modul jelvénye, forrásfokozata, és a homokozó jelölése. */
export const strip = (m: Mark): V => h('p', { class: 'uza ficmk', key: 'mk' }, h('span', { class: 'ub fic' }, m.badge), ` ${up(m.grade)}. `, m.sandbox ? h('span', { class: 'ub me' }, 'homokozóban módosított település') : null);
