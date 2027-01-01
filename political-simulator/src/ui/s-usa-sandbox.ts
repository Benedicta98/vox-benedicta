/**
 * Az amerikai képernyő „Homokozó” füle: szabályok, tisztségek, pártok és áramlatok, hangulat, gazdaság, események és tagállami felvétel. Csak homokozó módban látszik. A mostani értékek a nézetből jönnek, a parancsok az `App.us` útján futnak;
 * a beavatkozás a kiinduló állapotot változtatja meg, a következményét a modell számolja. Valós személy, név szerint nem nyilvántartott betöltő és a játékos helye nem választható: a vezérlő le van tiltva, mellette a motor indoklásával.
 * A többi lapról a `sbLink` (s-usa-kit.ts) hoz ide, a szerkesztendő tétellel előre kiválasztva.
 */
import type { App } from '../app/app.ts';
import type { UsCommand } from '../usa/types.ts';
import { AMENDMENTS, SUBJECTS } from '../usa/evolution.ts';
import { SB_CRISES, SB_EVENTS } from '../usa/sandbox.ts';
import * as US from '../usa/view.ts';
import { btn, empty, field, kv, note, num, pct, sec, select, slider } from './kit.ts';
import { dayS, leanVal, officeLi, pager } from './s-usa-bits.ts';
import { capital, dry, partyNameGap, rangeHu, ruleForm, ruleValue, say, shield } from './s-usa-cmd.ts';
import { refusal, send } from './s-usa-career.ts';
import { AXIS_ENDS, badge, goUs, n2, p0, p1, subnav, titled, topOf, vbadge, vkv, vt } from './s-usa-kit.ts';
import { type Child, h, type V } from './vdom.ts';

type Sub = 'rule' | 'seat' | 'party' | 'mood' | 'eco' | 'ev' | 'adm';
const SUBS: readonly [Sub, string][] = [['rule', 'Szabályok'], ['seat', 'Tisztségek'], ['party', 'Pártok'], ['mood', 'Hangulat'], ['eco', 'Gazdaság'], ['ev', 'Események'], ['adm', 'Felvétel']];
export function tabSandbox(a: App): V {
  const w = a.w!, q = a.v<Sub>('sb.sec', 'rule'), cur = SUBS.some(([k]) => k === q) ? q : 'rule', F: Record<Sub, (a: App) => Child> = { rule, seat, party, mood, eco, ev, adm }, L = US.logView(w, { src: 'user', n: 5 });
  return h('div', { key: 'sbx', ref: topOf('sb|' + cur) }, subnav(a, 'sb.sec', SUBS, cur, 'A homokozó részei'), h('div', { key: 'sb-' + cur }, F[cur](a)),
    h('section', { class: 'sec', key: 'last' }, h('h3', null, 'Legutóbbi beavatkozások'), L.rows.length ? [h('div', { class: 'list' }, L.rows.map((r, i) => h('div', { class: 'li', key: `${r.d}|${r.t}|${i}` }, h('span', { class: 'm' }, h('small', null, `${dayS(r.d)} · ${r.lvHu}`), h('b', null, r.t), r.fx.length ? h('small', null, r.fx.join('; ')) : null)))), h('div', { class: 'acts' }, btn('Mind a naplóban', () => goUs(a, 'log', { 'usa.log': { src: 'user' } }), { kind: 'ghost' }))] : note('Ebben a világban még nem történt beavatkozás. Az első után a világ végig a „Homokozóban módosított világ” jelölést viseli.')));
}
/** Küldés: siker esetén a megadott vázlatkulcsok törlődnek. */
function go(a: App, key: string, c: UsCommand, clear: readonly string[] = []): void { if (send(a, key, c)) { for (const k of clear) delete a.ui[k]; a.toast('A beavatkozás életbe lépett.'); } }
const foot = (a: App, key: string, label: string, f: () => void, off: boolean, why: string | null = null): Child => [why ? h('p', { class: 'uerr', key: 'w' }, say(a.w!, why)) : refusal(a, key), h('div', { class: 'acts' }, btn(label, f, { kind: 'pri', off: off || why !== null }))];
const pick = (label: string, c: Child): V => h('div', { class: 'fld' }, h('small', null, label), c);
const grid = (...c: Child[]): V => h('div', { class: 'uzff' }, c);
const unitOpts = (a: App, f: (s: US.StateRow) => boolean): [string, string][] => US.stateList(a.w!).filter(f).map((s): [string, string] => [String(s.st), s.hu]).sort((x, y) => x[1].localeCompare(y[1], 'hu'));
const livePs = (a: App, only?: (p: US.PartyRow) => boolean): [string, string][] => US.parties(a.w!).filter((p) => p.end === undefined && (!only || only(p))).map((p): [string, string] => [p.p.id, p.p.n + (p.only ? ` (csak itt: ${p.only})` : '')]);
const signed = (v: number, dg = 2): string => (v > 0 ? '+' : '') + num(v, dg);

// ---------------------------------------------------------------- szabályok
function rule(a: App): Child {
  const w = a.w!, sc = a.v('sb.r.sc', -1), L = US.ruleList(w, sc), G = [...new Set(L.map((r) => r.grp))], k0 = a.v('sb.r.k', ''), chosen = L.find((r) => r.k === k0), g = chosen?.grp ?? (G.includes(a.v('sb.r.g', '')) ? a.v('sb.r.g', '') : G[0]), R = L.filter((r) => r.grp === g), r = chosen ?? R[0], clear = (): void => { delete a.ui['sb.r.v']; a.ui['usa.err'] = null; };
  const e = ruleForm(w, sc, r), v = a.v('sb.r.v', String(r.raw)), x = ruleValue(e, v), same = v.trim().replace(',', '.') === String(r.raw), put = (s: string): void => { a.ui['usa.err'] = null; a.set('sb.r.v', s); };
  return sec('Szabály átírása', grid(pick('Hatókör', select(String(sc), [['-1', 'Szövetségi szabályok'], ...unitOpts(a, () => true)], (s) => { clear(); delete a.ui['sb.r.k']; a.set('sb.r.sc', Number(s)); }, 'Hatókör')), pick('Csoport', select(g, G.map((q): [string, string] => [q, capital(US.RULE_GROUP_HU[q] ?? q)]), (s) => { clear(); delete a.ui['sb.r.k']; a.set('sb.r.g', s); }, 'Csoport'))),
    h('div', { class: 'fr', style: 'margin:10px 0' }, select(r.k, R.map((q): [string, string] => [q.k, capital(q.hu)]), (s) => { clear(); a.set('sb.r.k', s); }, 'Szabály')), h('h4', { class: 'uh4' }, capital(r.hu)), vkv('Mostani érték', r.x, (s) => s), r.lockHu ? note(capital(r.lockHu) + '.') : null,
    e.t === 'b' || e.t === 'e' ? h('div', { class: 'fr', style: 'margin-top:10px' }, selectOff(v, e.opts ?? [], put, 'Új érték', !!e.why)) : e.why ? null : [field(e.t === 'd' ? 'Új nap (hónap-nap)' : `Új érték${e.unit ? ` (${e.unit})` : ''}`, v, put), e.t === 'n' ? note(`A megengedett tartomány: ${rangeHu(e)}${e.int ? ', egész szám' : ''}.`) : null, 'bad' in x && !same ? h('p', { class: 'uerr' }, x.bad) : null],
    foot(a, 'rule', 'Szabály átírása', () => { if ('v' in x) go(a, 'rule', { c: 'sb-rule', scope: sc, key: r.k, v: x.v }, ['sb.r.v']); }, same || 'bad' in x, e.why ?? null), note('A változás a következő érintett választástól vagy eljárástól hat; a már futó megbízatásokat nem rövidíti le.'));
}
/** Legördülő lista, amely letiltva is látszik. */
const selectOff = (v: string, o: [string, string][], f: (v: string) => void, label: string, off: boolean): V => (off ? h('span', { class: 'selw' }, h('select', { value: v, disabled: true, 'aria-label': label }, o.filter(([k]) => k === v).map(([k, l]) => h('option', { key: k, value: k, selected: true }, l)))) : select(v, o, f, label));

// ---------------------------------------------------------------- tisztségek
const KINDS: readonly US.OfficeRow['k'][] = ['S', 'H', 'D', 'C', 'J', 'G', 'LG', 'AG', 'SS', 'TR', 'AU', 'SP', 'SU', 'SL', 'M', 'CC', 'CE', 'SH', 'DA', 'CB', 'SB'];
const STEP = 15;
function seat(a: App): Child {
  const of = a.v('sb.s.of', ''), b = of ? US.officeBrief(a.w!.us!, of) : null; return b ? seatForm(a, b) : officePick(a, 'seat', 'Tisztség kiválasztása', 'Csak az a hely módosítható, amelyet kitalált személy tölt be, vagy amely üres.', (k) => { a.ui['usa.err'] = null; a.set('sb.s.of', k); });
}
/** Tisztségböngésző: a védett helyek gombja letiltva, a védelem oka a sorban. `only`: csak ez a tisztségfajta. */
function officePick(a: App, id: string, title: string, hint: string, f: (of: string) => void, only?: US.OfficeRow['k'], vacant = true): Child {
  const w = a.w!, k = only ?? a.v<US.OfficeRow['k']>('sb.o.k', 'H'), st = a.v('sb.o.st', ''), q = a.v('sb.o.q', ''), key = 'sb.o.at', free = a.v('sb.o.free', false), fed = k === 'C' || k === 'J', R = US.officials(w, { k, ...(st !== '' && !fed ? { st: Number(st) } : {}), ...(q.trim().length > 1 ? { q: q.trim() } : {}), n: free ? 5000 : STEP, from: free ? 0 : a.v(key, 0) });
  const all = free ? R.rows.filter((r) => shield(w, r) === null) : R.rows, at = Math.min(a.v(key, 0), Math.max(0, all.length - 1)), from = free ? at - (at % STEP) : a.v(key, 0), L = free ? all.slice(from, from + STEP) : all, total = free ? all.length : R.total, set = (x: string) => (v: string): void => { a.ui[key] = 0; a.set(x, v); };
  return sec(title, note(hint), grid(only ? null : pick('Tisztség', select(k, KINDS.map((x): [string, string] => [x, capital(US.OFFICE_KIND_HU[x])]), set('sb.o.k'), 'Tisztség')), fed ? null : pick('Tagállam', select(st, [['', 'Minden tagállam'], ...unitOpts(a, () => true)], set('sb.o.st'), 'Tagállam')), pick('Szűrés', select(free ? '1' : '', [['', 'Minden hely'], ['1', 'Csak módosítható']], (v) => { a.ui[key] = 0; a.set('sb.o.free', v === '1'); }, 'Szűrés'))),
    h('div', { style: 'margin-top:10px' }, field('Keresés a betöltő neve szerint', q, set('sb.o.q'), { ph: 'legalább két betű', max: 40 })), R.need ? empty(R.need) : L.length ? h('div', { class: 'list', key: id }, L.map((r) => { const no = shield(w, r) ?? (!vacant && !r.h.id ? 'A tisztség most betöltetlen.' : null); return h('div', { class: 'li', key: r.of }, h('span', { class: 'm' }, h('small', null, r.title), h('b', null, r.h.n), no ? h('small', null, no) : h('small', null, r.h.tag ? `${r.h.tag} személy` : 'betöltetlen', r.p.id && r.p.id !== '?' ? ` · ${r.p.n}` : '')), h('span', { class: 'e' }, btn('Kiválasztás', () => f(r.of), { small: true, off: no !== null }))); })) : empty(free ? 'Most nincs ilyen módosítható hely. Az első szimulált választások után kitalált személyek töltik be a helyeket.' : 'A szűrésnek egy tisztség sem felel meg.'), R.need ? null : pager(a, key, from, L.length, total, STEP));
}
function seatForm(a: App, b: US.OfficeBrief): Child {
  const w = a.w!, no = shield(w, b), st = b.st, P: [string, string][] = [...livePs(a, (p) => !p.only || p.only === US.stateName(st)), ['', 'független']], top = US.overview(w).top[0].id, p = P.some(([k]) => k === a.v('sb.s.p', top)) ? a.v('sb.s.p', top) : top, pid = a.v('sb.s.pid', ''), q = a.v('sb.s.q', '').trim(), set = (k: string) => (v: string): void => { a.ui['usa.err'] = null; a.set(k, v); };
  const hits = q.length > 1 ? US.searchPeople(w, q, 40).filter((x) => x.h.tag === 'kitalált' && !x.h.me).slice(0, 8) : [], who = pid ? US.personRef(w.us!, pid) : null, cmd: UsCommand = { c: 'sb-seat', of: b.of, party: p, ...(pid ? { pid } : {}) };
  return [h('div', { class: 'acts', style: 'margin:0 0 12px' }, btn('Másik tisztség', () => a.set('sb.s.of', ''), { kind: 'quiet', ico: 'left' })), sec('Kitalált személy ültetése', h('div', { class: 'list' }, officeLi(a, b)), no ? null : [grid(pick('Az új betöltő pártja', select(p, P, set('sb.s.p'), 'Párt'))),
    who ? h('div', { class: 'li on', key: 'who' }, h('span', { class: 'm' }, h('b', null, who.n), h('small', null, `${who.tag} személy`)), h('span', { class: 'e' }, btn('Inkább új személy', () => a.set('sb.s.pid', ''), { small: true }))) : [note('Alapesetben a modell új, kitalált személyt hoz létre. Meglévő kitalált személy név szerint választható.'), h('div', { style: 'margin-top:8px' }, field('Meglévő kitalált személy keresése', a.v('sb.s.q', ''), set('sb.s.q'), { ph: 'legalább két betű', max: 40 })), hits.length ? h('div', { class: 'list' }, hits.map((x) => h('div', { class: 'li', key: x.h.id }, h('span', { class: 'm' }, h('b', null, x.h.n), h('small', null, `${x.p.n}${x.title ? ` · ${x.title}` : ''}`)), h('span', { class: 'e' }, btn('Őt', () => { a.ui['sb.s.q'] = ''; a.ui['sb.s.p'] = x.p.id === '?' ? '' : x.p.id; a.set('sb.s.pid', x.h.id); }, { small: true }))))) : q.length > 1 ? note('Nincs ilyen nevű nyilvántartott kitalált személy.') : null]],
    foot(a, 'seat', 'A személy tisztségbe ültetése', () => go(a, 'seat', cmd, ['sb.s.pid', 'sb.s.q', 'sb.s.of']), false, no))];
}

// ---------------------------------------------------------------- pártok és áramlatok
/** A négy iránytengely csúszkái; `v`: a vázlat, `now`: a mostani állás. */
const axes = (v: readonly number[], f: (v: number[]) => void): Child => v.map((x, i) => slider(capital(US.AXES_HU[i]), x, 0, 1, 0.01, (y) => f(v.map((z, j) => (j === i ? y : z))), n2, { key: 'ax' + i, sub: `0 – ${AXIS_ENDS[i][0]}; 1 – ${AXIS_ENDS[i][1]}` }));
const differs = (x: readonly number[], y: readonly number[]): boolean => x.some((v, i) => Math.abs(v - y[i]) > 0.004);
function party(a: App): Child {
  const w = a.w!, P = livePs(a), id = P.some(([k]) => k === a.v('sb.p.id', '')) ? a.v('sb.p.id', '') : P[0][0], S = US.partySheet(w, id)!, C = S.currents.filter((c) => c.end === undefined), cu = C.find((c) => c.id === a.v('sb.p.cu', '')) ?? C[0], wipe = ['sb.p.pos', 'sb.p.org', 'sb.c.w', 'sb.c.m', 'sb.c.pos'], clear = (): void => { for (const k of wipe) delete a.ui[k]; a.ui['usa.err'] = null; };
  const pos0 = S.pos.map((x) => x.x.v ?? 0.5), org0 = S.row.org.v ?? 0, pos = a.v<number[]>('sb.p.pos', pos0), org = a.v('sb.p.org', org0), dp = differs(pos, pos0), dor = Math.abs(org - org0) > 0.004;
  return [sec('Párt', grid(pick('Párt', select(id, P, (v) => { clear(); delete a.ui['sb.p.cu']; a.set('sb.p.id', v); }, 'Párt'))), vkv('Szervezettség most', S.row.org, p0), slider('Új szervezettség', org, 0, 1, 0.01, (v) => a.set('sb.p.org', v), p0), h('h4', { class: 'uh4' }, 'Irány ', badge(S.pos[0].x.b)), axes(pos, (v) => a.set('sb.p.pos', v)),
      foot(a, 'party', 'A párt módosítása', () => go(a, 'party', { c: 'sb-party', party: id, ...(dp ? { pos } : {}), ...(dor ? { org } : {}) }, ['sb.p.pos', 'sb.p.org']), !dp && !dor)),
    cu ? currentForm(a, id, C, cu, clear) : null, foundForm(a)];
}
function currentForm(a: App, party: string, C: readonly US.CurrentView[], c: US.CurrentView, clear: () => void): V {
  const w0 = c.wb.v ?? 0, m0 = c.mom.v ?? 0, p0s = c.pos.map((x) => x.x.v ?? 0.5), wt = a.v('sb.c.w', Math.max(0.02, Math.min(0.95, w0))), mom = a.v('sb.c.m', m0), pos = a.v<number[]>('sb.c.pos', p0s), dw = a.ui['sb.c.w'] !== undefined && Math.abs(wt - w0) > 0.004, dm = Math.abs(mom - m0) > 0.004, dp = differs(pos, p0s), cmd: UsCommand = { c: 'sb-current', party, cu: c.id, ...(dw ? { w: wt } : {}), ...(dm ? { mom } : {}), ...(dp ? { pos } : {}) };
  return sec('Áramlat', grid(pick('Áramlat', select(c.id, C.map((x): [string, string] => [x.id, x.n]), (v) => { clear(); a.set('sb.p.cu', v); }, 'Áramlat'))), vkv('Súlya a szavazók között most', c.wb, p1), C.length > 1 ? slider('Új súly', wt, 0.02, 0.95, 0.01, (v) => a.set('sb.c.w', v), p0) : note('A párt egyetlen áramlatának súlya nem állítható.'), vkv('Lendülete most', c.mom, (v) => signed(v)), slider('Új lendület', mom, -1, 1, 0.05, (v) => a.set('sb.c.m', v), (v) => signed(v)), h('h4', { class: 'uh4' }, 'Irány ', badge(c.pos[0].x.b)), axes(pos, (v) => a.set('sb.c.pos', v)),
    foot(a, 'current', 'Az áramlat módosítása', () => go(a, 'current', cmd, ['sb.c.w', 'sb.c.m', 'sb.c.pos']), !dw && !dm && !dp));
}
function foundForm(a: App): V {
  const w = a.w!, n = a.v('sb.f.n', ''), gap = partyNameGap(w, n), pos = a.v<number[]>('sb.f.pos', [0.5, 0.5, 0.5, 0.5]), st = a.v('sb.f.st', '');
  return sec('Új párt', field('A párt neve', n, (v) => { a.ui['usa.err'] = null; a.set('sb.f.n', v); }, { max: 48, ph: '3–48 karakter' }), n.trim() && gap ? h('p', { class: 'uerr' }, gap) : null, grid(pick('Hol működjön?', select(st, [['', 'országosan'], ...unitOpts(a, () => true)], (v) => a.set('sb.f.st', v), 'Működési terület'))), h('h4', { class: 'uh4' }, 'Irány'), axes(pos, (v) => a.set('sb.f.pos', v)),
    foot(a, 'found', 'A párt megalapítása', () => go(a, 'found', { c: 'sb-found', name: n.trim(), pos, ...(st !== '' ? { only: Number(st) } : {}) }, ['sb.f.n', 'sb.f.pos', 'sb.f.st']), gap !== null));
}

// ---------------------------------------------------------------- hangulat, gazdaság
function mood(a: App): Child {
  const w = a.w!, O = US.overview(w), P = livePs(a), id = P.some(([k]) => k === a.v('sb.e.p', '')) ? a.v('sb.e.p', '') : P[0][0], x = a.v('sb.e.x', 0), ls = a.v('sb.l.st', -1) >= 0 ? a.v('sb.l.st', -1) : 43, lp = O.top.some((t) => t.id === a.v('sb.l.p', '')) ? a.v('sb.l.p', '') : O.top[0].id, lx = a.v('sb.l.x', 0), ax = a.v('sb.a.x', 0), LR = US.stateList(w).find((s) => s.st === ls)!, sup = O.support.find((s) => s.p.id === id);
  return [sec('Országos hangulat', grid(pick('Melyik párt javára?', select(id, P, (v) => a.set('sb.e.p', v), 'Párt'))), sup ? vkv('Várható országos aránya most', sup.x, p1) : null, slider('Eltolás', x, -1, 1, 0.05, (v) => a.set('sb.e.x', v), (v) => signed(v), { sub: 'log-esélyben; a hatása a fenti arányon azonnal látszik' }), note('A hatás fél év alatt a felére csökken.'), foot(a, 'env', 'A hangulat eltolása', () => go(a, 'env', { c: 'sb-env', party: id, shift: x }, ['sb.e.x']), x === 0)),
    sec('Egy tagállam pártállása', grid(pick('Tagállam', select(String(ls), unitOpts(a, (s) => s.k !== 'terr'), (v) => a.set('sb.l.st', Number(v)), 'Tagállam')), pick('Melyik párt javára?', select(lp, O.top.map((t): [string, string] => [t.id, t.n]), (v) => a.set('sb.l.p', v), 'Párt'))), kv('Pártállása most', leanVal(LR.lean, O.top), vbadge(LR.lean)), slider('Eltolás', lx, -1.5, 1.5, 0.05, (v) => a.set('sb.l.x', v), (v) => signed(v), { sub: 'log-esélyben; a hatása a fenti pártálláson azonnal látszik' }), foot(a, 'lean', 'A pártállás eltolása', () => go(a, 'lean', { c: 'sb-lean', party: lp, shift: lx, st: ls }, ['sb.l.x']), lx === 0)),
    sec('Az elnöki hivatal megítélése', vkv('Most', O.approval, (v) => `${num(v, 0)}/100`), note(O.approvalNote), slider('Eltolás', ax, -25, 25, 1, (v) => a.set('sb.a.x', v), (v) => `${signed(v, 0)} pont`), foot(a, 'ap', 'A megítélés eltolása', () => go(a, 'ap', { c: 'sb-ap', shift: ax }, ['sb.a.x']), ax === 0))];
}
const ECO: readonly ['growth' | 'unemp' | 'infl', string, number, number][] = [['growth', 'Növekedés', -12, 12], ['unemp', 'Munkanélküliség', 2, 20], ['infl', 'Infláció', -3, 20]];
function eco(a: App): Child {
  const e = a.w!.countries.USA.eco, now = (k: 'growth' | 'unemp' | 'infl'): number => Math.round(e[k] * 1000) / 10, val = (k: 'growth' | 'unemp' | 'infl', lo: number, hi: number): number => Math.max(lo, Math.min(hi, a.v('sb.g.' + k, now(k)))), ch = ECO.filter(([k]) => a.ui['sb.g.' + k] !== undefined && a.ui['sb.g.' + k] !== now(k));
  return sec(titled('A gazdaság pillanatnyi állapota', badge(a.w!.day > a.w!.us!.d0 ? 'sim' : 'est')), ECO.map(([k, l, lo, hi]) => slider(l, val(k, lo, hi), lo, hi, 0.1, (v) => a.set('sb.g.' + k, v), (v) => `${num(v, 1)}%`, { key: k, sub: `most ${pct(e[k])}; megengedett: ${num(lo)}% és ${num(hi)}% között` })), foot(a, 'eco', 'A gazdaság átírása', () => go(a, 'eco', Object.fromEntries([['c', 'sb-eco'], ...ch.map(([k, , lo, hi]) => [k, Math.round(val(k, lo, hi) * 10) / 1000])]) as unknown as UsCommand, ECO.map(([k]) => 'sb.g.' + k)), !ch.length), note('A mutatók innen a gazdasági modell szerint alakulnak tovább.'));
}

// ---------------------------------------------------------------- események, felvétel
/** Az esemény paraméterének választéka: kód és felirat. */
const SUBJ: Readonly<Record<string, [string, [string, string][]]>> = { crisis: ['A válság fajtája', Object.entries(SB_CRISES).map(([k, t]) => [k, capital(t)])], movement: ['A reform tárgya', Object.entries(SUBJECTS).map(([k, t]) => [k, capital(t)])], amend: ['A módosítás tárgya', Object.entries(AMENDMENTS).map(([k, t]) => [k, capital(t.hu)])], redraw: ['Körzetfajta', [['cd', 'Kongresszusi körzetek'], ['su', 'Tagállami felsőházi körzetek'], ['sl', 'Tagállami alsóházi körzetek']]] };
function ev(a: App): Child {
  const w = a.w!, k0 = a.v<string>('sb.x.k', 'vacancy'), k: string = k0 in SB_EVENTS ? k0 : 'vacancy', S = SUBJ[k], sub = S ? (S[1].some(([x]) => x === a.v('sb.x.s', '')) ? a.v('sb.x.s', '') : S[1][0][0]) : '', st = a.v('sb.x.st', 43), P = livePs(a), pid = P.some(([x]) => x === a.v('sb.x.p', '')) ? a.v('sb.x.p', '') : P[0][0], of: string = a.v<string>('sb.x.of', ''), need = k === 'vacancy' || k === 'recall', b = need && of && (k === 'vacancy' || of.startsWith('M:')) ? US.officeBrief(w.us!, of) : null;
  const set = (key: string) => (v: string): void => { a.ui['usa.err'] = null; a.set(key, v); }, C = k === 'split' ? US.partySheet(w, pid)!.currents.filter((c) => c.end === undefined) : [], cu = C.some((c) => c.id === a.v('sb.x.cu', '')) ? a.v('sb.x.cu', '') : '', head = h('div', { class: 'uzwd' }, pick('Esemény', select(k, Object.entries(SB_EVENTS).map(([x, t]): [string, string] => [x, capital(t.replace(/ \(.*\)$/, ''))]), (v) => { a.ui['usa.err'] = null; delete a.ui['sb.x.of']; a.set('sb.x.k', v); }, 'Esemény')));
  const cmd: UsCommand = { c: 'sb-event', k, ...(need ? { of } : {}), ...(k === 'redraw' ? { st } : {}), ...(k === 'split' ? { party: pid, ...(cu ? { sub: cu } : {}) } : {}), ...(S ? { sub } : {}) } as UsCommand, hint = SB_EVENTS[k].includes('(') ? note(capital(SB_EVENTS[k]) + '.') : null;
  if (need && !b) return [sec('Esemény kiváltása', head, hint), officePick(a, 'xof', k === 'recall' ? 'Melyik polgármesterről szavazzanak?' : 'Melyik tisztség üresedjen meg?', 'Valós személy tisztsége nem üresíthető meg.', (x) => { a.ui['usa.err'] = null; a.set('sb.x.of', x); }, k === 'recall' ? 'M' : undefined, false)];
  const why = a.speed > 0 ? null : dry(w, cmd); return sec('Esemény kiváltása', head, hint, b ? h('div', { class: 'list' }, officeLi(a, b), h('div', { class: 'acts' }, btn('Másik tisztség', () => a.set('sb.x.of', ''), { kind: 'quiet', ico: 'left' }))) : null, S || k === 'redraw' || k === 'split' ? grid(S ? pick(S[0], select(sub, S[1], set('sb.x.s'), S[0])) : null, k === 'redraw' ? pick('Tagállam', select(String(st), unitOpts(a, (s) => s.k === 'state'), (v) => a.set('sb.x.st', Number(v)), 'Tagállam')) : null, k === 'split' ? [pick('Párt', select(pid, P, set('sb.x.p'), 'Párt')), pick('Kiváló áramlat', select(cu, [['', 'a párttól legtávolabbi'], ...C.map((c): [string, string] => [c.id, c.n])], set('sb.x.cu'), 'Áramlat'))] : null) : null,
    foot(a, 'event', 'Esemény kiváltása', () => go(a, 'event', cmd, ['sb.x.of']), false, why));
}
function adm(a: App): Child {
  const w = a.w!, L = US.stateList(w).filter((s) => s.k !== 'state'), run = US.institutions(w).admissions; return sec('Tagállami felvétel kezdeményezése', note('A felvétel a rendes eljáráson megy végig: helyi népszavazás, majd a Kongresszus döntése. A kezdeményezés az eredményt nem írja elő.'), L.length ? h('div', { class: 'list' }, L.map((s) => { const no = a.speed > 0 ? null : dry(w, { c: 'sb-admit', st: s.st }), r = run.find((x) => x.st === s.st); return h('div', { class: 'li', key: s.id }, h('span', { class: 'm' }, h('b', null, s.hu), h('small', null, vt(s.pop, (v) => `${num(v)} lakos`), ' ', vbadge(s.pop)), r ? h('small', null, `felvételi eljárás: ${r.stgHu}`) : null, no ? h('small', null, no) : null), h('span', { class: 'e' }, btn('Kezdeményezés', () => go(a, 'adm', { c: 'sb-admit', st: s.st }), { small: true, off: no !== null }))); })) : empty('Már minden egység tagállam.'), refusal(a, 'adm'));
}
