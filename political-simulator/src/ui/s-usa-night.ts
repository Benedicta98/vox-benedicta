/**
 * Az amerikai választási éjszaka: teljes képernyős bemutató, amely a motor lezárt eredményeit egységenként nyitja meg (usa/reveal.ts). Nem szavazatszámlálás: nincs feldolgozottság, részleges szavazatarány vagy előrejelzés;
 * a testületi sáv csak a megnyitott egységekből áll. A képernyő önálló réteg az alkalmazás fölött; megnyitásakor az idő megáll, az állapotba semmit nem ír.
 */
import type { App } from '../app/app.ts';
import * as V from '../usa/view.ts';
import type { PartyTag, PersonRef } from '../usa/view.ts';
import { isNarrow } from './layout.ts';
import { add, board, margins, nightOf, nights, ordered, orderIn, ordersOf, reached, turns, type Board, type ChamberRow, type Mark, type Night, type Order, type Phase, type PhaseId, type Tally, type Turn, type Unit } from '../usa/reveal.ts';
import { calm, still } from '../app/motion.ts';
import { many } from '../i18n/plural.ts';
import { getLang, L } from '../i18n/ui.ts';
import { esc, hideTip, showTip, table } from './charts.ts';
import { btn, icon, iconBtn, note, seg, select } from './kit.ts';
import { hemi, pbg, pcol, ptg, rankOf, type SeatMark } from './s-usa-kit.ts';
import { boxOf, hasCounty, legendOf, mainScene, mountMap, noneText, spotScene, stateAt, type Level, type Look, type MapAsk } from './usnight-map.ts';
import { bodyCompare, lead, n1, nameOf, presCompare, pts, tagB } from './usnight-cmp.ts';
import type { MapShapes } from '../usa/view.ts';
import type { UsMap } from './usmap.ts';
import { type Child, h, render, type V as Node } from './vdom.ts';

type Tab = 'list' | 'table' | 'cmp';
interface Show {
  a: App; root: HTMLElement; N: Night; i: number; k: number[]; order: Order; play: boolean; speed: 1 | 2 | 4; sel: number; tab: Tab; lv: Level; look: Look; cmp: number;
  timer: number; raf: number; fade: number; main: { m: UsMap; off: () => void } | null; spot: { m: UsMap; off: () => void } | null; spotAt: HTMLElement | null; spotS: MapShapes | null; back: Element | null; units: Map<string, Unit[]>; said: string; hm: Map<string, SeatMark[]>; cty: boolean;
}
let cur: Show | null = null;
const PHASE: Record<PhaseId, [string, string]> = { P: ['Elnök', 'President'], S: ['Szenátus', 'Senate'], G: ['Kormányzók', 'Governors'], H: ['Képviselőház', 'House'], L: ['Tagállami kamarák', 'State chambers'] };
const UNIT: Record<PhaseId, [string, string]> = { P: ['tagállam', 'state'], S: ['verseny', 'race'], G: ['tagállam', 'state'], H: ['tagállam', 'state'], L: ['tagállam', 'state'] };
const SEAT: Record<PhaseId, [string, string]> = { P: ['elektor', 'elector'], S: ['hely', 'seat'], G: ['kormányzó', 'governor'], H: ['hely', 'seat'], L: ['kamara', 'chamber'] };
/** a megszámolt egység, illetve hely neve a szám után */
const counted = (T: Record<PhaseId, [string, string]>, id: PhaseId, n: number): string => L(T[id][0], many(n, T[id][1]));
/** a kamara többségének változása: a lista jelölése és a záró összesítés ugyanezt a három esetet különbözteti meg */
const TURN: Record<Turn, [string, string]> = { party: ['a többség változik', 'control changes'], lost: ['megszűnt a többség', 'majority lost'], won: ['többség alakult ki', 'majority gained'] };
const MARK: Record<Mark, [string, string]> = { disp: ['vitatott', 'disputed'], rec: ['újraszámlálás', 'recount'], run: ['második forduló dönt', 'goes to a runoff'] };
function orderText(ph: Phase, o: Order): string {
  if (o === 'margin') return ph.id === 'H' ? L('a legszorosabb körzetet adó tagállamok a végén', 'states with the closest district last') : ph.id === 'P' ? L('a legszorosabb tagállamok a végén', 'closest states last') : L('a legszorosabb versenyek a végén', 'closest races last');
  if (o === 'size') return ph.id === 'P' ? L('a legtöbb elektort adó tagállamok a végén', 'states with the most electors last') : L('a legtöbb helyet adó tagállamok a végén', 'states with the most seats last');
  return o === 'abc' ? L('betűrend', 'alphabetical') : L('népszámlálási régiónként: Északkelet, Középnyugat, Dél, Nyugat', 'by census region: Northeast, Midwest, South, West');
}
const narrow = isNarrow;

// ================================================================ lejátszás
const phase = (s: Show): Phase => s.N.phases[s.i];
function unitsOf(s: Show, i = s.i): Unit[] { const ph = s.N.phases[i], o = orderIn(ph, s.order), k = ph.id + o; let U = s.units.get(k); if (!U) s.units.set(k, (U = ordered(ph, o))); return U; }
const opened = (s: Show, i = s.i): Unit[] => unitsOf(s, i).slice(0, s.k[i]);
const done = (s: Show, i = s.i): boolean => s.k[i] >= s.N.phases[i].units.length;
/** Egy egység képernyőn töltött ideje: a szakasz utolsó, a sorrend szerint legfontosabb egységei tovább állnak. */
const wait = (s: Show): number => { const n = phase(s).units.length; if (done(s)) return 3200 / Math.sqrt(s.speed); return (1500 * (s.k[s.i] >= n - 6 ? 1.7 : 1)) / s.speed; };
function queue(s: Show): void { clearTimeout(s.timer); if (!s.play) return; s.timer = window.setTimeout(() => { if (cur !== s || !s.play) return; if (!done(s)) { go(s, s.k[s.i] + 1); } else if (s.i < s.N.phases.length - 1) { s.i++; s.sel = -1; s.fade = 1; draw(s); } else { s.play = false; draw(s); } queue(s); }, wait(s)); }
/** A szakasz első `k` egysége nyitva; előre lépéskor az új tagállam átmenettel színeződik. */
function go(s: Show, k: number): void {
  const n = phase(s).units.length, to = Math.max(0, Math.min(n, k)), one = to === s.k[s.i] + 1; s.k[s.i] = to; s.sel = -1; cancelAnimationFrame(s.raf); s.fade = 1;
  if (one && !still() && !calm()) { const t0 = performance.now(), T = Math.min(620, 900 / s.speed); s.fade = 0; const f = (t: number): void => { if (cur !== s) return; s.fade = Math.max(0, Math.min(1, (t - t0) / T)); maps(s); if (s.fade < 1) s.raf = requestAnimationFrame(f); }; s.raf = requestAnimationFrame(f); }
  draw(s);
}
function toggle(s: Show): void { s.play = !s.play; if (s.play && done(s) && s.i === s.N.phases.length - 1) { s.k = s.k.map(() => 0); s.i = 0; } draw(s); queue(s); }
function step(s: Show, d: number): void { s.play = false; clearTimeout(s.timer); if (d > 0 && done(s) && s.i < s.N.phases.length - 1) { s.i++; s.sel = -1; draw(s); } else if (d < 0 && !s.k[s.i] && s.i > 0) { s.i--; s.sel = -1; draw(s); } else go(s, s.k[s.i] + d); }
function finish(s: Show): void { s.play = false; clearTimeout(s.timer); if (done(s)) { s.N.phases.forEach((p, i) => { s.k[i] = p.units.length; }); s.i = s.N.phases.length - 1; draw(s); } else go(s, phase(s).units.length); }

// ================================================================ szövegek
const pname = (r: PersonRef): Child => [r.n, ' ', r.tag ? h('span', { class: `un-b ${r.tag === 'valós' ? 'doc' : ''}` }, r.tag === 'valós' ? L('valós', 'real') : L('kitalált', 'fictional')) : null, r.me ? h('span', { class: 'un-b' }, L('te', 'you')) : null];
const sums = (a: App, l: readonly Tally[]): Child => h('span', { class: 'un-seq' }, l.map((x) => h('span', { key: x.p.id }, ptg(a, x.p, true), ' ', h('b', null, n1(x.n, 0)))));
const flags = (u: Unit, ph: Phase): Child => [u.marks.map((m) => h('span', { key: m, class: 'un-f hot' }, L(...MARK[m]))), ph.id === 'L' ? (['party', 'lost', 'won'] as const).map((t) => { const k = turns([u])[t]; return k ? h('span', { key: 'f' + t, class: 'un-f' }, L(...TURN[t]), k > 1 ? L(` (${k} kamara)`, ` (${k} chambers)`) : null) : null; }) : u.flip ? h('span', { key: 'f', class: 'un-f' }, L('pártváltás', 'flip')) : null, u.sp ? h('span', { key: 'sp', class: 'un-f' }, L('időközi választás', 'special election')) : null];
const chName = (c: ChamberRow): string => (c.uni ? L('egykamarás törvényhozás', 'unicameral legislature') : c.k === 'U' ? L('felsőház', 'upper house') : L('alsóház', 'lower house'));
const control = (a: App, c: ChamberRow): Child => (c.np ? L('pártonkívüli kamara', 'nonpartisan') : c.ctl ? ptg(a, c.ctl, true) : L('nincs többség', 'no majority'));
/** Az egység eredménye egy sorban. */
function outcome(a: App, ph: Phase, u: Unit): Child {
  if (ph.id === 'H') return sums(a, u.add); if (ph.id === 'L') return h('span', { class: 'un-seq' }, (u.ch ?? []).filter((c) => c.voted).map((c) => h('span', { key: c.k }, chName(c), ': ', control(a, c))));
  return [u.p ? ptg(a, u.p) : null, u.m?.v != null ? ` +${pts(u.m.v, u.m.v < 0.01 ? 2 : 1)}` : u.sh?.length === 1 ? L(' · egyetlen jelölt', ' · unopposed') : ''];
}
const gains = (ph: Phase, u: Unit): string => ((ph.id === 'P' && u.size) || ph.id === 'H' ? `${u.size} ${counted(SEAT, ph.id, u.size)}` : '');
/** Mi hiányzik a szakaszból, és miért. */
function gapText(ph: Phase, N: Night): string | null {
  switch (ph.gap) {
    case 'noev': return L(`A ${N.y}. évi választáson az országos szavazat döntött, elektorok nélkül; az arány a végén olvasható.`, `In ${N.y} the national vote decided, without electors; the share is shown at the end.`);
    case 'old': if (ph.id === 'P') return L('A tagállami különbségek megmaradtak, az elektorok tagállami megoszlása nem; az elektorszám a tárolt végeredmény.', 'State margins survive, but not the electors by state; the elector count is the stored final result.');
    case 'seated': case 'sum': return ph.units.length ? L('A modell ebből a választásból már csak ezeket a részletes eredményeket őrzi; az összetétel a tárolt végeredmény.', 'Only these detailed results are still kept; the composition is the stored final result.') : L('Ebből a választásból csak a végeredmény maradt meg, tagállami részletek nem.', 'Only the final result survives, without state details.');
    default: return null;
  }
}

// ================================================================ testületi sáv, ülésrend
/** A mérleg két oldala: a bal oldali pártok balról, a többi jobbról; középen a még nem nyitott helyek. */
function sides(s: Show, l: readonly Tally[]): [Tally[], Tally[]] { const r = rankOf(s.a.w!), q = [...l].sort((x, y) => r(x.p.id) - r(y.p.id)), top = V.partySystem(s.a.w!).top, c = (r(top[0].id) + r(top[1].id)) / 2, left = (x: Tally): boolean => r(x.p.id) < c; return [q.filter(left), q.filter((x) => !left(x))]; }
function bar(s: Show, ph: Phase, b: Board): Child {
  const ann = banner(s, ph, b), end = done(s), sum: readonly Tally[] = b.sum ?? (end ? ph.total : []), T = Math.max(ph.seats, 1), [l, r] = sides(s, sum), cell = (x: Tally): Node => h('i', { key: x.p.id, style: `width:${(x.n / T) * 100}%;background:${pbg(s.a, x.p)}` }), rest = Math.max(0, ph.seats - sum.reduce((n, x) => n + x.n, 0)), /* a szakasz végén ami még hiányzik, az nem zárt egység, hanem a más jelöltre adott elektori szavazat */ away = end && !!ph.faithless, top = V.partySystem(s.a.w!).top, big = (p: PartyTag, c: string): Node => h('div', { class: `un-big ${c}` }, h('b', { key: 'n' }, b.sum || end ? n1(sum.find((x) => x.p.id === p.id)?.n ?? 0, 0) : '–'), h('span', { key: 'p' }, h('i', { class: 'dot', style: `background:${pbg(s.a, p)}` }), p.n));
  const lp = l.some((x) => x.p.id === top[0].id) || rankOf(s.a.w!)(top[0].id) <= rankOf(s.a.w!)(top[1].id) ? top : [top[1], top[0]], other = sum.filter((x) => !top.some((t) => t.id === x.p.id));
  if (!ph.seats) return h('div', { class: 'un-bar' }, h('p', { class: 'note' }, gapText(ph, s.N)));
  return h('div', { class: 'un-bar' }, h('div', { class: 'un-nums' }, big(lp[0], 'l'), h('div', { class: `un-mid${ann ? ' has' : ''}` }, ann, ph.need && !ann ? h('b', null, L(`${ph.need} kell a többséghez`, `${ph.need} needed for a majority`)) : null, ann ? null : h('small', null, b.sum || !end ? null : L('tárolt végeredmény · ', 'stored final result · '), b.sum && ph.base.length ? [L('most nem választott: ', 'not up now: '), sums(s.a, ph.base)] : `${ph.seats} ${counted(SEAT, ph.id, ph.seats)}`, other.length ? [L(' · a két nagy párton kívül: ', ' · outside the two major parties: '), sums(s.a, other)] : null)), big(lp[1], 'r')),
    h('div', { class: 'un-stack', role: 'img', 'aria-label': `${sum.map((x) => `${x.p.n}: ${x.n}`).join(', ')}${rest ? `; ${away ? L('más jelöltre szavazott', 'cast for others') : L('még nem nyitottuk meg', 'not opened yet')}: ${rest}` : ''}` }, l.map(cell), h('i', { key: '_', class: 'rest', style: `width:${(rest / T) * 100}%` }), r.map(cell), ph.need ? h('em', { style: `left:${((ph.need - 0.5) / T) * 100}%` }) : null, ph.need ? h('em', { style: `left:${(1 - (ph.need - 0.5) / T) * 100}%` }) : null));
}
function plan(s: Show, ph: Phase, b: Board): Child {
  if ((ph.id !== 'S' && ph.id !== 'H') || (!b.sum && !done(s))) return null; const sum = b.sum ?? ph.total, [l, r] = sides(s, sum), key = ph.id + s.a.theme + sum.map((x) => x.p.id + x.n).join(), rest = Math.max(0, ph.seats - sum.reduce((n, x) => n + x.n, 0)); let M = s.hm.get(ph.id + '|' + key);
  if (!M) { const mk = (x: Tally): SeatMark[] => Array.from({ length: x.n }, () => ({ col: pcol(s.a, x.p.col), tip: x.p.n, ...(x.p.big || x.p.id.length <= 1 ? {} : { alt: 1 as const }) })); M = [...l.flatMap(mk), ...Array.from({ length: rest }, (): SeatMark => ({ col: 'none', tip: L('még nem nyitottuk meg', 'not opened yet'), vac: 1 })), ...r.flatMap(mk)]; if (s.hm.size > 8) s.hm.clear(); s.hm.set(ph.id + '|' + key, M); }
  return h('div', { class: 'un-hemi', key: 'hemi' }, hemi(M, `${ph.seats - rest} / ${ph.seats}`, L('ismert hely', 'seats known'), `${L(...PHASE[ph.id])}: ${sum.map((x) => `${x.p.n} ${x.n}`).join(', ')}`));
}

// ================================================================ közelkép
/** A kiválasztott tagállam megnyitott egységei, kiválasztás nélkül a legutóbb megnyitott egység. */
function focus(s: Show): { st: number; L: Unit[]; shut: boolean } { const O = opened(s); if (s.sel >= 0) { const q = O.filter((u) => u.st === s.sel); return { st: s.sel, L: q, shut: !q.length && phase(s).units.some((u) => u.st === s.sel) }; } const u = O.at(-1); return { st: u?.st ?? -1, L: u ? [u] : [], shut: false }; }
function shareBars(s: Show, u: Unit): Child { const q = (u.sh ?? []).filter((x) => (x.x.v ?? 0) >= 0.005); return q.length > 1 ? h('div', { class: 'un-sh' }, q.map((x) => h('div', { key: x.p.id }, h('span', null, ptg(s.a, x.p, true)), h('i', null, h('b', { style: `width:${(x.x.v ?? 0) * 100}%;background:${pbg(s.a, x.p)}` })), h('b', null, `${n1((x.x.v ?? 0) * 100)}%`)))) : null; }
function spotlight(s: Show, ph: Phase): Child {
  const f = focus(s); if (f.st < 0) return h('section', { class: 'un-spot intro', key: 'spot' }, h('h3', null, L(...PHASE[ph.id])), h('p', null, intro(s, ph)), ph.gap && ph.gap !== 'noev' ? note(gapText(ph, s.N)) : null);
  const nm = f.L[0] ? nameOf(f.L[0]) : getLang() === 'en' ? V.stateRegion(f.st).en : V.stateName(f.st);
  return h('section', { class: 'un-spot', key: 'spot' }, h('h3', null, nm, f.L.map((u) => flags(u, ph)), s.sel >= 0 ? iconBtn('x', L('Kiválasztás törlése', 'Clear selection'), () => { s.sel = -1; draw(s); }) : null),
    f.shut ? h('p', null, L('Ezt a tagállamot még nem nyitottuk meg.', 'This state has not been opened yet.')) : !f.L.length ? h('p', null, noneText(ph)) : f.L.map((u) => h('div', { key: u.key, class: 'un-res' }, h('p', { class: 'un-out' }, outcome(s.a, ph, u), gains(ph, u) ? h('em', null, gains(ph, u)) : null),
      u.w ? h('p', null, u.marks.length ? L('Az élen: ', 'Leading: ') : L('Megválasztva: ', 'Elected: '), pname(u.w)) : null, u.split ? h('p', null, L('Megosztott elektorok: ', 'Split electors: '), sums(s.a, u.split)) : null, ph.compact && ph.id === 'P' && u.p && u.add[0]?.p.id !== u.p.id ? h('p', null, L('Az elektorokat a népszavazati megállapodás szerint az országos szavazás győztese kapja: ', 'Under the popular-vote compact the electors go to the national winner: '), sums(s.a, u.add)) : null,
      ph.id === 'G' && u.p && u.add[0]?.p.id !== u.p.id ? h('p', null, L('A döntésig az összesítésben a hivatalban lévő kormányzó pártjánál szerepel: ', 'Until decided, the tally keeps it with the sitting governor’s party: '), sums(s.a, u.add)) : null,
      u.marks.length ? h('p', { class: 'un-soft' }, u.marks.includes('disp') ? L('Vitatott eredmény: az újraszámlálás hátravan, ez az előzetes állás.', 'Disputed: a recount is pending; this is the preliminary standing.') : u.marks.includes('run') ? L('Senki sem érte el a küszöböt: a második forduló dönt, ez az első forduló állása.', 'Nobody reached the threshold: a runoff decides; this is the first-round standing.') : L('Újraszámlálás vagy jogvita folyik: az eredmény nem végleges.', 'A recount or dispute is pending: not final.')) : null,
      shareBars(s, u), ph.id === 'P' && u.from ? h('p', null, `${s.N.prev}: `, lead(s.a, prevOf(s, u.st)), ' ', tagB(prevB(s))) : u.from && u.flip ? h('p', null, L('Korábban: ', 'Previously: '), ptg(s.a, u.from)) : null, u.was ? h('p', null, L('Az ülésező Képviselőházban: ', 'In the sitting House: '), sums(s.a, u.was)) : null, u.near !== undefined ? h('p', null, L('A legszorosabb körzet különbsége: ', 'Closest district margin: '), pts(u.near, u.near < 0.01 ? 2 : 1)) : null,
      u.to?.v != null ? h('p', null, L('Részvétel: ', 'Turnout: '), `${n1(u.to.v * 100)}%`) : null, u.ch ? u.ch.map((c) => h('p', { key: c.k }, chName(c), ': ', c.np ? control(s.a, c) : sums(s.a, c.by), ' ', c.flip ? h('span', { class: 'un-f' }, L(...TURN[c.flip])) : c.sworn && !c.np ? c.voted ? L(' (már megalakult; a korábbi többség: nincs adat)', ' (already sworn in; previous control: no data)') : L(' (már megalakult; a választás napi összetétele nincs megőrizve)', ' (already sworn in; the composition on election day is not kept)') : c.voted ? null : L(' (most nem választott)', ' (not up now)'))) : null)),
    h('div', { class: `un-zoom${showsSpot(s) ? '' : ' off'}`, key: 'zoom', ref: (e: HTMLElement) => { if (s.spotAt !== e) { s.spot?.off(); s.spotAt = e; lastSpot = ''; s.spot = mountSpot(s, e); } } }), showsSpot(s) ? h('small', { class: 'un-cap', key: 'cap' }, ph.id === 'H' ? L('Kongresszusi körzetek a győztes pártja szerint', 'Congressional districts by winning party') : s.look === 'old' ? L(`Megyei különbségek, ${s.cmp}`, `County margins, ${s.cmp}`) : s.look === 'swing' && hasCounty(s.a.w!, s.cmp) ? L(`Megyei elmozdulás ${s.cmp} óta`, `County swing since ${s.cmp}`) : L('Megyék a tárolt különbségük szerint', 'Counties by stored margin')) : null);
}
const prevOf = (s: Show, st: number): number | null => { const v = margins(s.a.w!, 'st', s.N.prev).v[st]; return v === v ? v : null; };
const prevB = (s: Show): 'doc' | 'sim' => (margins(s.a.w!, 'st', s.N.prev).b === 'sim' ? 'sim' : 'doc');
function intro(s: Show, ph: Phase): string {
  const n = ph.units.length; if (!n) return '';
  const what = ph.id === 'H' ? L(`Mind a ${ph.seats} hely megnyílik, tagállamonként.`, `All ${ph.seats} seats open, state by state.`) : ph.id === 'L' ? ph.gap ? L(`${n} tagállam megőrzött eredménye nyílik meg egyenként: melyik párté a többség.`, `The ${n} stored ${many(n, 'state result')} ${many(n, 'opens', 'open')} one by one, showing who holds the majority.`) : L(`${n} tagállam választott törvényhozást: egyenként megnyílik, melyik párté a többség.`, `${n} ${many(n, 'state')} elected legislators: they open one by one, showing who holds the majority.`) : ph.id === 'P' ? L(`${n} eredmény nyílik meg egyenként: az 50 tagállam és a főváros.`, `${n} ${many(n, 'result')} open one by one: the 50 states and D.C.`) : L(`${n} verseny eredménye nyílik meg egyenként.`, `${n} race ${many(n, 'result opens', 'results open one by one')}.`);
  return what + (s.N.prelim ? L(' Az eredmények előzetesek: a hitelesítés még hátravan.', ' Results are preliminary: certification is still ahead.') : '');
}

// ================================================================ listák, táblák
function list(s: Show, ph: Phase): Child {
  const O = opened(s); if (!O.length) return h('p', { class: 'note' }, L('Még egy egység sincs nyitva.', 'Nothing has been opened yet.')); const f = focus(s);
  return h('div', { class: 'un-list' }, [...O].reverse().map((u) => h('button', { key: u.key, type: 'button', class: f.L.includes(u) ? 'on' : '', 'aria-pressed': s.sel === u.st ? 'true' : 'false', onclick: () => pick(s, s.sel === u.st ? -1 : u.st) }, h('span', null, h('b', null, nameOf(u)), flags(u, ph)), h('span', { class: 'r' }, outcome(s.a, ph, u), gains(ph, u) ? h('small', null, gains(ph, u)) : null))));
}
function tables(s: Show, ph: Phase): Child {
  const O = [...opened(s)].sort((a, b) => nameOf(a).localeCompare(nameOf(b), getLang())), w = s.a.w!, st = L('Tagállam', 'State'), cell = (u: Unit): Node => h('span', null, nameOf(u), u.sp ? ` (${L('időközi', 'special')})` : '', u.marks.map((m) => h('small', { key: m }, ` ${L(...MARK[m])}`))), flip = (u: Unit): string => (u.flip ? ` (${L('pártváltás', 'flip')})` : ''), mh = L('Különbség, pont', 'Margin, pts'), pt = (v: number): string => n1(Math.abs(v) * 100, 2), left = ph.units.length - O.length, f = focus(s), nm = f.L[0] ? nameOf(f.L[0]) : '', out: Child[] = [];
  const T = ph.id === 'P' ? { head: [st, L('Győztes', 'Winner'), mh, ...(ph.exact ? [L('Elektor', 'Electors')] : []), String(s.N.prev)], rows: O.map((u) => [cell(u), ptg(s.a, u.p!, true), u.m?.v != null ? pt(u.m.v) : '–', ...(ph.exact ? [u.split || u.add[0]?.p.id !== u.p?.id ? h('span', null, sums(s.a, u.add)) : String(u.size)] : []), h('span', null, u.from ? ptg(s.a, u.from, true) : '–', flip(u))]) }
    : ph.id === 'H' ? { head: [st, L('Helyek', 'Seats'), L('Legszorosabb körzet, pont', 'Closest district, pts')], rows: O.map((u) => [cell(u), h('span', null, sums(s.a, u.add)), u.near !== undefined ? pt(u.near) : '–']) }
      : ph.id === 'L' ? { head: [st, L('Felsőház', 'Upper house'), L('Alsóház', 'Lower house')], rows: O.map((u) => [cell(u), ...(['U', 'L'] as const).map((k) => { const c = u.ch?.find((x) => x.k === k); return c ? h('span', null, control(s.a, c), c.flip ? ` (${L(...TURN[c.flip])})` : '', c.voted || c.sworn ? '' : ` (${L('nem választott', 'not up')})`) : '–'; })]) }
        : { head: [st, L('Párt', 'Party'), mh, L('Győztes', 'Winner')], rows: O.map((u) => [cell(u), h('span', null, ptg(s.a, u.p!, true), flip(u)), u.m?.v != null ? pt(u.m.v) : '–', h('span', null, u.w ? pname(u.w) : '–')]) };
  out.push(O.length ? table(T) : null, left ? note(L(`Még nem nyitottuk meg: ${left}.`, `Not opened yet: ${left}.`)) : null);
  if (ph.id === 'P' && f.L.length && hasCounty(w, s.N.y)) { const v = margins(w, 'cty', s.N.y).v, S = V.mapShapes(w, 'cty', f.st); out.push(h('details', { key: 'c' + f.st, open: s.cty, ontoggle: (e: Event) => { const o = (e.target as HTMLDetailsElement).open; if (o !== s.cty) { s.cty = o; draw(s); } } }, h('summary', null, L(`Megyék: ${nm} (${S.keys.length})`, `Counties: ${nm} (${S.keys.length})`)), s.cty ? table({ head: [L('Megye', 'County'), mh], rows: S.keys.map((k, i): [string, number] => [S.n[i], v[Number(k.slice(4))]]).sort((a, b) => a[0].localeCompare(b[0], 'hu')).map(([n, x]) => [n, h('span', null, lead(s.a, x === x ? x : null))]) }) : null)); }
  if (ph.id === 'H' && f.L[0]?.seats) out.push(h('h4', { key: 'hs' }, `${nm}: ${L('körzetek', 'districts')}`), table({ head: [L('Körzet', 'District'), L('Párt', 'Party'), mh, L('Megválasztva', 'Elected')], rows: f.L[0].seats.map((x) => [String(x.d), ptg(s.a, x.p, true), x.m === null ? '–' : x.m >= 1 ? L('nincs nagy pártbeli ellenfél', 'no major-party opponent') : pt(x.m), h('span', null, x.mark ? L(...MARK[x.mark]) : x.h ? pname(x.h) : '–')]) }));
  return out;
}

// ================================================================ bejelentés
function banner(s: Show, ph: Phase, b: Board): Child {
  const r = reached(ph, b), end = done(s), prel = s.N.prelim ? L('előzetes eredmény', 'preliminary result') : '';
  if (ph.id === 'P' && r) { const t = s.N.tickets.find((x) => x.p.id === r.p.id)?.pres; return h('div', { class: 'un-ann', key: 'ann-P', role: 'status' }, h('i', { class: 'dot', style: `background:${pbg(s.a, r.p)}` }), h('div', null, h('b', null, r.firm ? L(`${r.p.n}: megvan a ${ph.need} elektor`, `${r.p.n} has reached ${ph.need} electors`) : L(`${r.p.n}: a vitatott tagállamokkal együtt van meg a ${ph.need} elektor`, `${r.p.n} reaches ${ph.need} electors only with disputed states`)), h('small', null, t ? [pname(t), ' · '] : null, L('a megnyitott tagállamok alapján', 'from opened states alone'), prel ? ` · ${prel}` : ''))); }
  if (r) return h('div', { class: 'un-ann', key: 'ann-' + ph.id, role: 'status' }, h('i', { class: 'dot', style: `background:${pbg(s.a, r.p)}` }), h('div', null, h('b', null, r.firm ? L(`${L(...PHASE[ph.id])}: ${r.p.n}, többség (${ph.need} hely)`, `${L(...PHASE[ph.id])}: ${r.p.n} majority (${ph.need} seats)`) : L(`${L(...PHASE[ph.id])}: ${r.p.n}, többség a nem végleges helyekkel együtt`, `${L(...PHASE[ph.id])}: ${r.p.n} majority only with seats not yet final`)), h('small', null, L('a megnyitott eredmények alapján', 'from opened results alone'), prel ? ` · ${prel}` : '')));
  if (end && ph.id === 'P' && ph.total.length && !s.N.win) return h('div', { class: 'un-ann', key: 'ann-0', role: 'status' }, h('div', null, h('b', null, L('Egyik jelölt sem érte el a szükséges elektorszámot', 'No candidate reached the required number of electors')), h('small', null, L('A döntés a Kongresszusé; a bemutató ezt nem dönti el.', 'Congress decides; this show does not.'))));
  return null;
}
/**
 * A pártváltások száma a szakasz végén; ugyanazt számolja, amit a lista megjelöl. A motor kamaránkénti száma csak a párttól párthoz került többséget tartalmazza, ezért a megszűnt és a most kialakult többség külön áll.
 * Ahol a részletek már nem teljesek, a motor tárolt száma jelenik meg, ekként megnevezve.
 */
export function flipsText(ph: Phase, n: number | undefined): string[] {
  if (n === undefined) return [];
  if (ph.id !== 'L') { const on = ph.units.filter((u) => u.flip).length, soft = ph.units.filter((u) => !u.flip && u.marks.length && u.p && u.from && u.from.id !== u.p.id).length; return [`${L('Pártváltás: ', 'Flips: ')}${n} ${counted(SEAT, ph.id, n)}${soft && on + soft === n ? L(`, ebből ${soft} még nem végleges`, `, ${soft} of them not final yet`) : ''}`]; }
  if (!ph.exact) return [L(`A tárolt összesítés szerint ${n} kamarában lett más párté a többség.`, `By the stored totals, control changed party in ${n} ${many(n, 'chamber')}.`)];
  const t = turns(ph.units), k = t.blank ? n : t.party, o = [L(`Többségváltás: ${k} kamarában lett más párté a többség${t.lost ? `, ${t.lost} kamarában megszűnt` : ''}${t.won ? `, ${t.won} kamarában most alakult ki` : ''}.`, `Control changed party in ${k} ${many(k, 'chamber')}${t.lost ? `; the majority was lost in ${t.lost}` : ''}${t.won ? `; a majority was gained in ${t.won}` : ''}.`)];
  if (t.blank) o.push(L(`${t.blank} kamara már megalakult: a korábbi többségüket a modell nem őrzi, ezért a listában nincs jelölésük.`, `${t.blank} ${many(t.blank, 'chamber')} ${many(t.blank, 'has', 'have')} already been sworn in: the previous control is not kept, so the list does not flag them.`)); return o;
}
/** A szakasz végén: a motor összesítése és az országos szavazatarány, amely csak végeredményként létezik. */
function closing(s: Show, ph: Phase): Child {
  if (!done(s) || !ph.units.length) return null; const c = V.cycleSheet(s.a.w!, s.N.y)?.c, pv = ph.id === 'P' ? c?.pv : ph.id === 'H' ? c?.hv : undefined, F = c?.flips, n = ph.id === 'S' ? F?.s : ph.id === 'G' ? F?.gov : ph.id === 'H' ? F?.h : ph.id === 'L' ? F?.ch : undefined;
  return h('div', { class: 'un-end', key: 'end' }, h('b', null, L('Minden egység nyitva', 'All units open')), ph.total.length ? h('p', null, L('Végeredmény a modell összesítése szerint: ', 'Final total in the model: '), sums(s.a, add(ph.total))) : null, pv ? h('p', null, L('Országos szavazatarány (végeredmény): ', 'National vote share (final): '), h('span', { class: 'un-seq' }, pv.filter((x) => (x.x.v ?? 0) >= 0.002).map((x) => h('span', { key: x.p.id }, ptg(s.a, x.p, true), ` ${n1(x.x.v! * 100)}%`)))) : null, c?.to && (ph.id === 'P' || (ph.id === 'H' && s.N.k === 'mid')) ? h('p', null, L('Részvétel: ', 'Turnout: '), `${n1((c.to.v ?? 0) * 100)}%`) : null, flipsText(ph, n).map((x, i) => h('p', { key: 'f' + i }, x)),
    ph.faithless ? h('p', null, L(`Az elektorok szavazásán ${ph.faithless} elektor más jelöltre szavazott, ezért a végeredmény eltér a tagállami eredmények összegétől.`, `${ph.faithless} ${many(ph.faithless, 'elector')} voted for someone else, so the final total differs from the sum of state results.`)) : null, ph.id === 'P' && ph.units.some((u) => u.marks.length) ? h('p', { class: 'un-soft' }, L('A vitatott tagállamokról az újraszámlálás dönt, amely a szimulációban még nem zajlott le.', 'Recounts, still ahead in the simulation, decide the disputed states.')) : null);
}

// ================================================================ térkép
function ask(s: Show): MapAsk { const ph = phase(s), O = opened(s), u = O.at(-1); return { w: s.a.w!, ph, open: O, y: s.N.y, cmp: s.cmp, look: ph.id === 'P' ? s.look : 'now', lv: s.lv === 'cty' && hasCounty(s.a.w!, s.look === 'old' ? s.cmp : s.N.y) && (s.look !== 'swing' || hasCounty(s.a.w!, s.cmp)) ? 'cty' : 'st', th: s.a.theme, sel: s.sel >= 0 ? s.sel : s.k[s.i] && !done(s) ? u?.st ?? -1 : -1, narrow: narrow(), plan: s.a.w!.day < s.N.d + 50 ? 'run' : 'cur', ...(s.fade < 1 && u ? { fade: { st: u.st, t: s.fade } } : {}) }; }
const showsSpot = (s: Show): boolean => { const f = focus(s), ph = phase(s); return f.L.length > 0 && !!((ph.id === 'P' && hasCounty(s.a.w!, s.look === 'old' ? s.cmp : s.N.y)) || ph.id === 'H'); };
function tip(s: Show, st: number, key: string): string {
  const ph = phase(s), U = ph.units.filter((u) => u.st === st), O = opened(s).filter((u) => u.st === st), nm = getLang() === 'en' ? V.stateRegion(st).en : V.stateName(st); if (!nm) return ''; if (!U.length) return `<b>${esc(nm)}</b><br>${noneText(ph)}`; if (!O.length && s.look !== 'old') return `<b>${esc(nm)}</b><br>${L('még nem nyitottuk meg', 'not opened yet')}`;
  const top = V.partySystem(s.a.w!).top, cty = key.startsWith('cty:'); if (cty || (ph.id === 'P' && s.look !== 'now')) {
    const at = (y: number): number => margins(s.a.w!, cty ? 'cty' : 'st', y).v[cty ? Number(key.slice(4)) : st], now = s.look === 'now', v = s.look === 'old' ? at(s.cmp) : now ? at(s.N.y) : at(s.N.y) - at(s.cmp);
    return `<b>${esc(cty ? V.countyName(Number(key.slice(4))) : nm)}</b>${cty ? esc(nm) + '<br>' : '<br>'}${now ? '' : s.look === 'old' ? `${s.cmp}: ` : L(`elmozdulás ${s.cmp} óta: `, `swing since ${s.cmp}: `)}${v === v ? `${esc(top[v >= 0 ? 0 : 1].n)} +${pts(v)}` : L('nincs adat', 'no data')}`;
  }
  if (key.startsWith('cd:')) { const q = O[0].seats?.find((x) => 'cd:' + x.of.slice(2) === key); if (q) return `<b>${esc(nm)}, ${q.d}.</b><br>${esc(q.p.n)}${q.m !== null && q.m < 1 ? ` +${pts(q.m)}` : ''}${q.mark ? `<br>${L(...MARK[q.mark])}` : ''}`; }
  return `<b>${esc(nm)}</b><br>${O.map((u) => (u.p ? `${esc(u.p.n)}${u.m?.v != null ? ` +${pts(u.m.v)}` : ''}` : u.add.map((x) => `${esc(x.p.s)} ${x.n}`).join(', ')) + (u.marks.length ? `<br>${u.marks.map((m) => L(...MARK[m])).join(', ')}` : '')).join('<br>')}`;
}
function wire(s: Show, m: UsMap): void { m.onHover = (x, px, py) => { const st = x ? stateAt(s.a.w!, x.key, x.piece) : -1, t = st >= 0 && !narrow() ? tip(s, st, x!.key) : ''; if (t) showTip(px, py, t); else hideTip(); }; m.onEscape = () => close(s); }
function mountMain(s: Show, e: HTMLElement): { m: UsMap; off: () => void } { const o = mountMap(e); wire(s, o.m); o.m.setInset(8, 10, narrow() ? 24 : 16, 10); o.m.onPick = (x) => { hideTip(); const st = stateAt(s.a.w!, x.key, x.piece); pick(s, st === s.sel ? -1 : st); }; o.m.onMove = (k) => { if (k.startsWith('st:')) pick(s, Number(k.slice(3))); }; return o; }
function mountSpot(s: Show, e: HTMLElement): { m: UsMap; off: () => void } { const o = mountMap(e); wire(s, o.m); o.m.setInset(4, 4, 4, 4); return o; }
function pick(s: Show, st: number): void { s.sel = st; if (st >= 0) { s.play = false; clearTimeout(s.timer); } draw(s); }
/** A két vászon az állapothoz igazítva; csak a tényleges változás rajzol. */
let lastSpot = '';
function maps(s: Show): void {
  const q = ask(s), ph = q.ph; if (s.main) { s.main.m.resize(); s.main.m.setScene(mainScene(q, `${L(...PHASE[ph.id])}, ${s.N.y}: ${q.open.length} / ${ph.units.length}. ${L('A megnyitott eredmények a Táblázat fülön olvashatók.', 'Opened results are listed on the Table tab.')}`)); }
  const f = focus(s); if (!s.spot || !showsSpot(s)) return; const nm = nameOf(f.L[0]), sc = spotScene(q, f.st, s.sel < 0 && s.fade < 1 ? Math.ceil(s.fade * 8) / 8 : 1, nm); if (!sc) return; s.spot.m.resize(); s.spot.m.setScene(sc); const k = `${sc.S.lv}|${f.st}|${s.spot.m.W}x${s.spot.m.H}`; if (s.spotS !== sc.S || k !== lastSpot) { s.spotS = sc.S; lastSpot = k; s.spot.m.fit(boxOf(sc.S), true); }
}

// ================================================================ képernyő
function draw(s: Show): void {
  if (cur !== s) return; const a = s.a, ph = phase(s), U = unitsOf(s), b = board(ph, U, s.k[s.i]), o = orderIn(ph, s.order), W = nights(a.w!), title = s.N.k === 'pres' ? L(`Választási éjszaka, ${s.N.y}`, `Election night ${s.N.y}`) : L(`Félidős választási éjszaka, ${s.N.y}`, `Midterm election night ${s.N.y}`), q = ask(s), u = opened(s).at(-1);
  const ctry = ph.id === 'P' && hasCounty(a.w!, s.look === 'old' ? s.cmp : s.N.y) && (s.look !== 'swing' || hasCounty(a.w!, s.cmp)), ord = h('label', { class: 'un-ord' }, h('span', null, L('Sorrend', 'Order')), select(o, ordersOf(ph).map((x): [Order, string] => [x, { margin: L('szorosság szerint', 'by closeness'), size: L('méret szerint', 'by size'), abc: L('betűrendben', 'alphabetical'), region: L('régiónként', 'by region') }[x]]), (v) => { s.order = v as Order; s.k[s.i] = 0; s.sel = -1; draw(s); queue(s); }, L('A megnyitás sorrendje', 'Order of opening')));
  s.said = u ? `${nameOf(u)}: ${u.p ? `${u.p.n}${u.m?.v != null ? ` +${pts(u.m.v)}` : ''}` : u.add.map((x) => `${x.p.n} ${x.n}`).join(', ')}` : '';
  render(s.root,
    h('header', { class: 'un-top' }, h('div', { class: 'un-ttl' }, h('h2', null, title, s.N.prelim ? h('span', { class: 'un-b' }, L('előzetes', 'preliminary')) : null), h('p', { class: 'un-lab' }, h('b', null, L('SZIMULÁCIÓ', 'SIMULATION')), L(' · a végeredmény bemutatása, nem szavazatszámlálás · sorrend: ', ' · a presentation of the final result, not a vote count · order: '), orderText(ph, o))),
      W.length > 1 ? h('span', { class: 'un-yr' }, select(String(s.N.y), W.map((x): [string, string] => [String(x.y), `${x.y}${x.full ? '' : L(' (részben megőrzött)', ' (partly kept)')}`]), (v) => { void openNight(a, Number(v)); }, L('Választás éve', 'Election year'))) : null, h('button', { type: 'button', class: 'ib un-x', 'aria-label': L('Bezárás', 'Close'), title: L('Bezárás', 'Close'), onclick: () => close(s) }, icon('x'))),
    h('nav', { class: 'un-ph', 'aria-label': L('A bemutató szakaszai', 'Parts of the show') }, s.N.phases.map((p, i) => h('button', { key: p.id, type: 'button', class: i === s.i ? 'on' : '', 'aria-pressed': i === s.i ? 'true' : 'false', onclick: () => { s.i = i; s.sel = -1; s.fade = 1; draw(s); queue(s); } }, h('b', null, L(...PHASE[p.id])), h('small', null, `${s.k[i]} / ${p.units.length}`)))),
    bar(s, ph, b),
    h('div', { class: 'un-main' }, h('div', { class: 'un-left' }, h('div', { class: 'un-map', key: 'map', ref: (e: HTMLElement) => { if (!s.main) s.main = mountMain(s, e); } }), 
      h('div', { class: 'un-leg', key: 'leg' }, ph.id === 'P' ? h('div', { class: 'un-look' }, seg<Look>([['now', String(s.N.y)], ['old', String(s.cmp)], ['swing', L('Elmozdulás', 'Swing')]], s.look, (v) => { s.look = v; draw(s); }, L('Mit mutat a térkép', 'What the map shows')), ctry ? seg<Level>([['st', L('Tagállamok', 'States')], ['cty', L('Megyék', 'Counties')]], s.lv, (v) => { s.lv = v; draw(s); }, L('A térkép részletessége', 'Map detail')) : null) : null, h('div', { class: 'un-lg' }, legendOf(q).map((x, i) => h('span', { key: i }, h('i', { class: `usw ${x.f.pat}`, style: `--c:${x.f.c}` }), x.t)), ph.id === 'P' && s.look !== 'now' ? h('span', { key: 'b' }, `${s.cmp}: `, tagB(margins(a.w!, 'st', s.cmp).b === 'sim' ? 'sim' : 'doc')) : null))),
      h('aside', { class: 'un-side', 'data-k': ph.id }, closing(s, ph), plan(s, ph, b), spotlight(s, ph), h('div', { class: 'un-tabs', key: 'tabs' }, seg<Tab>([['list', L('Megnyitva', 'Opened')], ['table', L('Táblázat', 'Table')], ['cmp', L('Összevetés', 'Compare')]], s.tab, (v) => { s.tab = v; draw(s); }, L('Nézet', 'View'))), h('div', { class: 'un-tab', key: 't-' + s.tab + ph.id }, s.tab === 'list' ? list(s, ph) : s.tab === 'table' ? tables(s, ph) : ph.id === 'P' ? presCompare(a, s.N.y, opened(s), { st: s.sel >= 0 ? s.sel : focus(s).st, year: s.cmp, setSt: (x) => pick(s, x), setYear: (y) => { s.cmp = y; draw(s); } }) : bodyCompare(a, ph.id, s.N.y, done(s))))),
    h('footer', { class: 'un-ctl' }, h('div', { class: 'un-btns' }, iconBtn('left', L('Egy egységgel vissza', 'One unit back'), () => step(s, -1), false, !s.k[s.i] && !s.i), h('button', { type: 'button', class: 'btn pri un-play', onclick: () => toggle(s) }, icon(s.play ? 'pause' : 'play', 18), h('span', null, s.play ? L('Szünet', 'Pause') : L('Lejátszás', 'Play'))), iconBtn('right', L('A következő egység megnyitása', 'Open the next unit'), () => step(s, 1), false, done(s) && s.i === s.N.phases.length - 1), iconBtn('next', done(s) ? L('Minden szakasz megnyitása', 'Open everything') : L('A szakasz végére', 'To the end of this part'), () => finish(s))),
      h('div', { class: 'un-prog' }, h('b', null, `${L('megnyitva', 'opened')}: ${b.open} / ${b.of} ${counted(UNIT, ph.id, b.of)}`), h('div', { class: 'un-tr', 'aria-hidden': 'true' }, h('i', { style: `width:${b.of ? (b.open / b.of) * 100 : 0}%` }))), h('div', { class: 'un-set' }, seg<string>([['1', '1×'], ['2', '2×'], ['4', '4×']], String(s.speed), (v) => { s.speed = Number(v) as 1; draw(s); queue(s); }, L('Sebesség', 'Speed')), ord)),
    h('p', { class: 'un-sr', 'aria-live': 'polite' }, s.play && s.speed > 1 ? '' : s.said));
  const f = document.activeElement as HTMLButtonElement | null; if (!s.root.contains(f) || f?.disabled) (s.root.querySelector<HTMLElement>('.un-play') ?? s.root).focus({ preventScroll: true }); /* az eltűnt vagy letiltott gomb fókusza nem eshet ki a rétegből: onnan a szóköz az alkalmazás óráját indítaná */
  maps(s);
}
const KEY = (s: Show) => (e: KeyboardEvent): void => {
  e.stopPropagation(); const t = e.target as Element; if (e.key === 'Escape') { e.preventDefault(); close(s); return; }
  if (e.key === 'Tab') { const L = [...s.root.querySelectorAll<HTMLElement>('button:not([disabled]),select,summary,canvas[tabindex]')].filter((x) => x.offsetParent), i = L.indexOf(t as HTMLElement); if (L.length && ((e.shiftKey && i <= 0) || (!e.shiftKey && i === L.length - 1))) { e.preventDefault(); L[e.shiftKey ? L.length - 1 : 0].focus(); } return; }
  if (e.ctrlKey || e.metaKey || e.altKey || t.closest('select,input,canvas')) return; if (e.key === 'ArrowRight') { e.preventDefault(); step(s, 1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); step(s, -1); } else if (e.key === ' ' && !t.closest('button,summary')) { e.preventDefault(); toggle(s); }
};
function close(s: Show): void {
  if (cur !== s) return; cur = null; clearTimeout(s.timer); cancelAnimationFrame(s.raf); hideTip(); s.main?.off(); s.spot?.off(); s.root.remove(); removeEventListener('resize', resize); document.getElementById('app')?.removeAttribute('inert'); (s.back as HTMLElement | null)?.focus?.(); s.a.redraw();
}
const resize = (): void => { if (cur) draw(cur); };
/** Megnyitja egy szövetségi választási nap bemutatóját; `false`, ha arról az évről nincs szimulált választás. */
export function openNight(a: App, y: number): boolean {
  const w = a.w; if (!w || !V.hasView(w)) return false; const N = nightOf(w, y); if (!N || !N.phases.length) return false; const back = cur?.back ?? document.activeElement; if (cur) close(cur); a.setSpeed(0);
  const root = document.createElement('div'); root.id = 'usnight'; root.tabIndex = -1; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', L('Választási éjszaka', 'Election night')); document.body.append(root); document.getElementById('app')?.setAttribute('inert', '');
  const s: Show = { a, root, N, i: 0, k: N.phases.map(() => 0), order: 'margin', play: !still() && N.phases[0].units.length > 0, speed: 1, sel: -1, tab: 'list', lv: 'st', look: 'now', cmp: N.prev || 2024, timer: 0, raf: 0, fade: 1, main: null, spot: null, spotAt: null, spotS: null, back, units: new Map(), said: '', hm: new Map(), cty: false };
  cur = s; root.dataset.cover = ''; lastSpot = ''; root.addEventListener('keydown', KEY(s)); addEventListener('resize', resize); draw(s); root.focus(); queue(s); return true;
}
/** Nyitógomb a megállás dobozába, az eredmények lapjára; `null`, ha az évről nincs szimulált szövetségi választás. */
export function nightBtn(a: App, y: number | undefined, o: { kind?: 'pri' | 'ghost'; small?: boolean } = {}): Node | null { return y !== undefined && a.w && V.hasView(a.w) && nights(a.w).some((n) => n.y === y) ? btn(L('Választási éjszaka', 'Election night'), () => { openNight(a, y); }, { kind: o.kind ?? 'pri', small: o.small }) : null; }
