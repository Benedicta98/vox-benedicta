/**
 * Az amerikai képernyő Napló füle: az oksági napló szintre, fajtára, tagállamra, forrásra, pártra, személyre és időszakra szűrve; minden bejegyzés az okaival és a következményeivel.
 * A szűrő az `usa.log` felületi kulcsban él (`LogFilter`), ezért más fülek kész szűrővel is ide ugorhatnak. Egyszerre ötven sor látszik, lapozóval.
 */
import type { App } from '../app/app.ts';
import { dayOf } from '../core/calendar.ts';
import * as US from '../usa/view.ts';
import { nameT } from '../usa/view.ts';
import type { LogFilter, LogRow } from '../usa/view.ts';
import { btn, iconBtn, note, num, select } from './kit.ts';
import { dayL, part, party, stateOpts, usec, why, year } from './s-usa-bits.ts';
import { person } from './s-usa-kit.ts';
import { openUnit } from './s-usa-unit.ts';
import { type Child, h, type V } from './vdom.ts';

const STEP = 50, WT = 0.6;
/** Keskeny felületen a szűrők összecsukva kezdenek, hogy a napló látszódjon (ugyanaz a feltétel, mint shell.ts: isNarrow; böngésző nélkül széles). */
const narrow = (): boolean => typeof innerWidth === 'number' && (innerWidth <= 760 || innerWidth / innerHeight <= 0.9);
const LEVELS: [string, string][] = [['', 'Minden szint'], ['F', 'Szövetségi'], ['S', 'Tagállami'], ['L', 'Helyi']];
const GROUPS: [string, string][] = [['', 'Minden esemény'], ['elect', 'Szövetségi választások (mind)'], ['st', 'Tagállami események (mind)'], ['lo', 'Helyi események (mind)']];
const KINDS: [string, string][] = [...GROUPS, ...US.LOG_KINDS.map((k): [string, string] => [k.k, k.hu])];
const SRC_SHORT: Readonly<Record<LogRow['src'], string>> = { doc: 'dokumentált kezdőállapot', pend: 'a kezdőnap előtt eldőlt változás', sim: 'szimulált esemény', user: 'a játékos beavatkozása' };
const SRCS: [string, string][] = [['', 'Minden forrás'], ...(Object.entries(SRC_SHORT) as [string, string][])];
/** A bejegyzés forrásának jelvénye; a hosszú magyarázat rámutatásra és az Adatok fülön olvasható. */
const srcBadge = (r: LogRow): V => h('span', { class: `ub ${r.src === 'user' ? 'me' : r.src}`, title: r.srcHu }, SRC_SHORT[r.src]);

/** Egy naplósor. A név és az egység hivatkozás; a szöveg a tárolt, helyőrzőkből feloldott bejegyzés. */
function row(a: App, r: LogRow): V {
  const w = a.w!, u = r.u ? US.unitRef(w, r.u) ?? unitOfSt(w, r.u) : null;
  return h('div', { class: 'li uzlg', key: `${r.d}|${r.k}|${r.u ?? ''}|${r.t}` }, h('div', { class: 'm' }, h('small', null, `${dayL(r.d)} · ${r.kHu} · ${r.lvHu} `, srcBadge(r)), h('b', null, r.t), why(r.why, r.fx),
    r.a.length || u || r.p.length ? h('div', { class: 'uzrf' }, u ? h('button', { type: 'button', class: 'plk', onclick: () => openUnit(a, u.key) }, u.n) : null, r.a.map((p) => h('span', { key: p.id }, person(a, p), p.tag ? h('button', { type: 'button', class: 'plk uzfl', title: `Csak a vele kapcsolatos bejegyzések: ${p.n}`, 'aria-label': `Szűrés erre a személyre: ${p.n}`, onclick: () => set(a, { person: p.id }) }, 'szűrés') : null)), r.p.map((p) => h('span', { key: p.id }, party(a, p)))) : null));
}
/** A naplóban a tagállami egység kétbetűs kódja áll. */
let CODES: Map<string, number> | null = null;
function unitOfSt(w: NonNullable<App['w']>, code: string): US.UnitRef | null { const i = (CODES ??= new Map(US.stateList(w).map((s) => [s.id, s.st]))).get(code); return i === undefined ? null : US.unitRef(w, 'st:' + i); }
/** A szűrő módosítása; minden változás az első lapra visz. */
function set(a: App, p: Partial<Record<keyof LogFilter, unknown>>): void { const f: Record<string, unknown> = { ...a.v<LogFilter>('usa.log', {}), ...p }; delete f.at; for (const k of Object.keys(f)) if (f[k] === undefined || f[k] === '') delete f[k]; a.set('usa.log', f); }

export function tabLog(a: App): V {
  const w = a.w!, f = a.v<LogFilter>('usa.log', {}), at = f.at ?? 0, L = US.logView(w, { ...f, at, n: STEP }), y0 = year(US.dataView(w).d0), y1 = year(w.day), ys = Array.from({ length: y1 - y0 + 1 }, (_, i): [string, string] => [String(y0 + i), String(y0 + i)]), P = US.parties(w), q = a.v('usa.log.q', '');
  const cnt = new Map(US.logCounts(w.us!).map((x) => [x.k, x.n])), sum = (g: string): number => [...cnt].reduce((s, [k, n]) => s + (k.startsWith(g + '.') ? n : 0), 0), kinds = KINDS.filter(([k]) => !k || k === f.k || cnt.get(k) || (GROUPS.some((g) => g[0] === k) && sum(k))).map(([k, hu]): [string, string] => [k, k ? `${hu} (${num(cnt.get(k) ?? sum(k))})` : hu]);
  const chips: [string, () => void][] = []; if (f.person) chips.push([`személy: ${nameT(US.personRef(w.us!, f.person))}`, () => set(a, { person: undefined })]); if (f.u !== undefined) chips.push([`egység: ${(US.unitRef(w, f.u) ?? unitOfSt(w, f.u))?.n ?? f.u}`, () => set(a, { u: undefined })]);
  const any = Object.keys(f).some((k) => k !== 'at'), hits = q.trim().length > 1 ? US.searchPeople(w, q, 8) : [], field = (l: string, c: Child): V => h('div', { class: 'fld' }, h('small', null, l), c);
  const set1 = Object.keys(f).filter((k) => k !== 'at').length;
  return h('div', null, part(a, 'logf', set1 ? `Szűrők (${set1} beállítva)` : 'Szűrők', () => [h('div', { class: 'uzff' },
    field('Szint', select(f.lv ?? '', LEVELS, (v) => set(a, { lv: v }), 'Szint')), field('Fajta (zárójelben a kezdet óta)', select(f.k ?? '', kinds, (v) => set(a, { k: v }), 'Eseményfajta')), field('Tagállam', select(f.st === undefined ? '' : String(f.st), stateOpts('Minden egység'), (v) => set(a, { st: v === '' ? undefined : +v }), 'Tagállam')),
    field('Forrás', select(f.src ?? '', SRCS, (v) => set(a, { src: v }), 'Forrás')), field('Párt', select(f.party ?? '', [['', 'Minden párt'], ...P.map((p): [string, string] => [p.p.id, `${p.p.s}: ${nameT(p.p)}`])], (v) => set(a, { party: v }), 'Párt')), field('Súly', select(f.minWt ? 'k' : '', [['', 'Minden bejegyzés'], ['k', 'Csak a kiemelt események']], (v) => set(a, { minWt: v ? WT : undefined }), 'Súly')),
    field('Ettől az évtől', select(f.from === undefined ? '' : String(year(f.from)), [['', 'A kezdettől'], ...ys], (v) => set(a, { from: v === '' ? undefined : dayOf(+v, 1, 1) }), 'Kezdő év')), field('Eddig az évig', select(f.to === undefined ? '' : String(year(f.to)), [['', 'Máig'], ...ys], (v) => set(a, { to: v === '' ? undefined : dayOf(+v, 12, 31) }), 'Záró év'))),
    h('label', { class: 'field uzfs' }, h('span', null, 'Személy'), h('input', { type: 'search', value: q, placeholder: 'név részlete', autocomplete: 'off', oninput: (e: Event) => a.set('usa.log.q', (e.target as HTMLInputElement).value) })),
    hits.length ? h('div', { class: 'list uzht' }, hits.map((x) => h('button', { type: 'button', class: 'li', key: x.h.id, onclick: () => { a.ui['usa.log.q'] = ''; set(a, { person: x.h.id }); } }, h('span', { class: 'm' }, h('b', null, nameT(x.h)), h('small', null, [x.h.tag, x.title].filter(Boolean).join(' · ')))))) : q.trim().length > 1 ? note('Nincs ilyen nevű személy.') : null], !narrow()),
    chips.length || any ? h('div', { class: 'acts' }, chips.map(([t, g]) => h('span', { class: 'uzch', key: t }, t, iconBtn('x', 'Szűrő törlése: ' + t, g))), btn('Minden szűrő törlése', () => { a.ui['usa.log.q'] = ''; a.set('usa.log', {}); }, { kind: 'ghost' })) : null,
    usec('log', `${num(L.total)} bejegyzés`, null, L.total ? h('div', { class: 'list' }, L.rows.map((r) => row(a, r))) : note(L.held ? 'Nincs a szűrőnek megfelelő bejegyzés.' : 'A napló még üres: a szimuláció a kezdőnapon áll.'), nav(a, at, L.rows.length, L.total)),
    note(`A napló a legutóbbi bejegyzéseket őrzi (most ${num(L.held)}); a fajták melletti számok a már kiesetteket is tartalmazzák. Az okok a döntés pillanatában érvényes számokat idézik.`));
}
const nav = (a: App, at: number, n: number, total: number): V | null => (total <= STEP ? null : h('div', { class: 'uzg' }, btn('Újabbak', () => go(a, at - STEP), { kind: 'ghost', off: at <= 0 }), h('span', null, `${num(at + 1)}–${num(at + n)} / ${num(total)}`), btn('Régebbiek', () => go(a, at + STEP), { kind: 'ghost', off: at + n >= total })));
const go = (a: App, at: number): void => a.set('usa.log', { ...a.v<LogFilter>('usa.log', {}), at: Math.max(0, at) });
