/**
 * Politikai idővonal: a játékban történt szerkezeti változások krónikája (kormányok, pártelnökök, pártok születése és megszűnése,
 * frakcióváltások, időközi választások), a pártrendszer alakulásának ábrája, a szereplők és a pártok játékbeli története.
 * Minden itt látható bejegyzés szimulált esemény; a dokumentált, valós adatok külön nézetben szerepelnek.
 */
import { isResidual } from '../world/residual.ts';
import type { App } from '../app/app.ts';
import type { Actor, Chron, ChronKind, Nation, Party } from '../world/types.ts';
import { type Child, h, type V } from './vdom.ts';
import { dot, empty, kv, note, pct, sec, select } from './kit.ts';
import { esc } from './charts.ts';
import { type Lane, type LaneO, lanes, prov } from './blocks.ts';
import { FENCE } from './series.ts';
import { fmtDate, ymd } from '../core/calendar.ts';

const KIND: Record<ChronKind, string> = {
  election: 'Választás', gov: 'Új kormány', govfall: 'Kormánybukás', confidence: 'Bizalmi szavazás', pm: 'Kormányfőváltás', coalition: 'Koalíció', minister: 'Minisztercsere', reshuffle: 'Kormányátalakítás',
  leader: 'Pártelnökváltás', founded: 'Új párt', split: 'Pártszakadás', merged: 'Egyesülés', dissolved: 'Megszűnés', defect: 'Frakcióváltás', byelection: 'Időközi választás', snap: 'Előrehozott választás', head: 'Államfő', generation: 'Fiatalítás',
};
const GROUPS: [string, string, ChronKind[]][] = [
  ['all', 'Minden esemény', []],
  ['party', 'Pártok', ['leader', 'founded', 'split', 'merged', 'dissolved', 'defect', 'generation']],
  ['gov', 'Kormány', ['gov', 'govfall', 'confidence', 'pm', 'coalition', 'minister', 'reshuffle', 'head']],
  ['el', 'Választások', ['election', 'snap', 'byelection']],
];
/**
 * A bejegyzés okai: a szimuláció állapotából feljegyzett tényezők (src/game/context.ts: because, chron). Rövid oklista egy sorban, a hosszabb
 * (például a választás okmérlege) tételenként külön sorban jelenik meg; régi mentés sorainál nincs ok, ott a rész elmarad.
 */
const whyLine = (c: Chron): V | null => (!c.why?.length ? null : c.why.length > 3 ? h('small', { class: 'why' }, 'Okok:', c.why.map((x, i) => h('span', { key: i }, `– ${x}`))) : h('small', { class: 'why' }, `Okok: ${c.why.join('; ')}.`));
const color = (n: Nation, id?: string): string => n.parties.find((p) => p.id === id)?.color ?? 'var(--dim)';

function entry(a: App, c: Chron, i: number): V {
  const n = a.w!.nation, who = (c.actors ?? []).map((id) => n.actors[id]).find((x) => x), go = who ? () => a.go('people', { actor: who.id }) : c.party && n.parties.some((p) => p.id === c.party) ? () => a.go('party', { partySel: c.party }) : undefined;
  return h(go ? 'button' : 'div', { key: `${c.day}-${i}`, type: go ? 'button' : undefined, class: 'li', onclick: go }, h('span', { class: 'm' }, h('b', null, c.text), h('small', null, c.party ? dot(color(n, c.party)) : null, ` ${KIND[c.kind]} · ${fmtDate(c.day, 'hu', true)}`), whyLine(c)));
}

/** A pártok életútja a játék kezdete óta: sávonként egy párt, a kiválás és a beolvadás összekötő vonallal, a parlamenti választások függőleges jelöléssel. */
function partyLanes(a: App): Child {
  const w = a.w!, n = w.nation, ch = n.chron ?? [], t0 = w.start, t1 = Math.max(w.day, t0 + 30), born = new Map<string, number>();
  for (const c of ch) if ((c.kind === 'founded' || c.kind === 'split') && c.party && !born.has(c.party)) born.set(c.party, c.day);
  const rows = n.parties.filter((p) => !isResidual(p) && (p.active || p.ended !== undefined)).map((p) => ({ p, from: born.get(p.id) ?? t0, to: p.active ? t1 : p.ended ?? t1 })).sort((x, y) => x.from - y.from || (n.support[y.p.id] ?? 0) - (n.support[x.p.id] ?? 0));
  if (rows.length < 2) return null;
  const row = (id?: string): number => (id ? rows.findIndex((q) => q.p.id === id) : -1);
  const el = n.elections.filter((e) => e.kind === 'parliament' && e.day >= t0 && e.simulated), links: NonNullable<LaneO['links']> = [];
  const list = rows.map((r, i): Lane => {
    const P = r.p, par = row(P.from), tgt = !P.active ? row(P.into) : -1;
    if (par >= 0) links.push({ at: r.from, a: par, b: i, color: P.color });
    if (tgt >= 0) links.push({ at: r.to, a: i, b: tgt, color: P.color, dash: true });
    const how = `${esc(P.name)}<br>${born.has(P.id) ? `${par >= 0 ? `kivált: ${esc(rows[par].p.short)}, ` : 'alakult: '}${fmtDate(r.from, 'hu', true)}` : `alapítva: ${P.founded}`}${P.active ? `<br>támogatottság: ${pct(n.support[P.id] ?? 0)}` : `<br>${tgt >= 0 ? `beolvadt: ${esc(rows[tgt].p.short)}` : 'megszűnt'}, ${fmtDate(r.to, 'hu', true)}`}`;
    return { key: P.id, name: P.short, off: !P.active, tip: how, on: () => a.go('party', { partySel: P.id }), segs: [{ from: r.from, to: r.to, color: P.color, past: !P.active, end: !P.active && tgt < 0 }] };
  });
  return sec(['A pártrendszer alakulása', prov('sim')], lanes(list, { from: t0, to: t1, label: 'A pártok életútja a játék kezdete óta', marks: el.map((e) => ({ day: e.day, label: 'választás' })), links }),
    note(`Egy sáv egy párt a játék kezdetétől máig. A függőleges összekötés kiválást, a szaggatott összekötés beolvadást jelöl, a sáv végén a keresztvonal megszűnést. ${el.length > FENCE ? `A parlamenti választásokat (${el.length}) rövid jelek mutatják a tengelyen.` : 'A szaggatott függőleges vonalak a parlamenti választások.'} Kattintásra a párt adatlapja nyílik meg.`));
}

function byElections(a: App): Child {
  const n = a.w!.nation, l = [...(n.byel ?? [])].reverse(), v = n.vacant ?? [], nm = (id: string): string => n.parties.find((p) => p.id === id)?.short ?? id, seat = (cid: string): string => n.cons.find((c) => c.id === cid)?.name ?? cid;
  if (!l.length && !v.length) return null;
  return sec('Időközi választások', v.length ? h('div', { class: 'list' }, v.map((x) => h('div', { key: 'v' + x.cid, class: 'li' }, h('span', { class: 'm' }, h('b', null, `${seat(x.cid)}: betöltetlen hely`), h('small', null, `${x.name} (${nm(x.party)}) ${x.why}`)), h('span', { class: 'e' }, h('b', null, fmtDate(x.due, 'hu', true)), 'kitűzve')))) : null,
    h('div', { class: 'list' }, l.slice(0, 40).map((x, i) => h('div', { key: i, class: 'li' }, h('span', { class: 'm' }, h('b', null, dot(color(n, x.winner)), ` ${seat(x.cid)}: ${nm(x.winner)}${x.winner !== x.prev ? ` (korábban: ${nm(x.prev)})` : ''}`), h('small', null, `${fmtDate(x.day, 'hu', true)} · ${x.name} · ${Object.entries(x.shares).sort((p, q) => q[1] - p[1]).slice(0, 3).map(([p, s]) => `${nm(p)} ${pct(s)}`).join(', ')}`)), h('span', { class: 'e' }, h('b', null, pct(x.turnout, 0)), 'részvétel')))));
}

/** Az archívum „Idővonal” füle. */
export function timeline(a: App): Child {
  const w = a.w!, n = w.nation, f = a.v<string>('tl.f', 'all'), kinds = GROUPS.find((g) => g[0] === f)?.[2] ?? [], all = n.chron ?? [], l = [...all].filter((c) => !kinds.length || kinds.includes(c.kind)).reverse().slice(0, 400), by = new Map<number, [Chron, number][]>();
  l.forEach((c, i) => { const y = ymd(c.day).y; (by.get(y) ?? by.set(y, []).get(y)!).push([c, i]); });
  return [note('Szimulált események a játék kezdete óta. Nem valós történések és nem előrejelzés.'), f === 'all' || f === 'party' ? partyLanes(a) : null, f === 'el' ? byElections(a) : null,
    h('div', { style: 'margin:14px 0 4px' }, select(f, GROUPS.map((g) => [g[0], g[1]] as [string, string]), (v) => a.set('tl.f', v), 'Szűrés')),
    [...by].map(([y, x]) => sec(String(y), h('div', { class: 'list' }, x.map(([c, i]) => entry(a, c, i))))), l.length ? null : empty(all.length ? 'Ebben a csoportban még nem történt semmi.' : 'A játék kezdete óta még nem történt szerkezeti változás.')];
}

/** Egy szereplő játékbeli pályája: a krónika őt érintő bejegyzései. Valós személynél a dokumentált pályától elkülönítve jelenik meg. */
export function simCareer(a: App, x: Actor): Child {
  const n = a.w!.nation, l = (n.chron ?? []).filter((c) => c.actors?.includes(x.id)).reverse();
  return [note(x.q ? 'Szimulált események a játékban. Nem a valós személy életrajzi adatai.' : 'A szereplő pályája a játék kezdete óta.'), l.length ? h('div', { class: 'list' }, l.slice(0, 60).map((c, i) => h('div', { key: i, class: 'li' }, h('span', { class: 'm' }, h('b', null, c.text), h('small', null, `${KIND[c.kind]} · ${fmtDate(c.day, 'hu', true)}`), whyLine(c))))) : empty('A játék kezdete óta nem történt vele feljegyzett változás.')];
}
export const simCareerCount = (n: Nation, x: Actor): number => (n.chron ?? []).filter((c) => c.actors?.includes(x.id)).length;

/** Egy párt története a játékban: eredete, sorsa és a krónika őt érintő bejegyzései. */
export function partyHistory(a: App, P: Party): Child {
  const n = a.w!.nation, l = (n.chron ?? []).filter((c) => c.party === P.id).reverse(), from = n.parties.find((p) => p.id === P.from), into = n.parties.find((p) => p.id === P.into), kids = n.parties.filter((p) => p.from === P.id), joined = n.parties.filter((p) => p.into === P.id);
  if (!l.length && !from && !into && !kids.length && !joined.length && P.active) return null;
  const link = (p: Party): V => h('button', { type: 'button', class: 'ptag', onclick: () => a.go('party', { partySel: p.id }) }, dot(p.color), p.short);
  return sec('Története a játékban', from ? kv('Eredete', ['kivált: ', link(from)]) : null, kids.length ? kv('Kivált belőle', kids.map((p) => [link(p), ' '])) : null, joined.length ? kv('Beolvadt', joined.map((p) => [link(p), ' '])) : null,
    !P.active ? kv('Sorsa', into ? ['beolvadt: ', link(into)] : 'megszűnt', P.ended ? fmtDate(P.ended, 'hu', true) : undefined) : null,
    l.length ? h('div', { class: 'list' }, l.slice(0, 14).map((c, i) => h('div', { key: i, class: 'li' }, h('span', { class: 'm' }, h('b', null, c.text), h('small', null, `${KIND[c.kind]} · ${fmtDate(c.day, 'hu', true)}`), whyLine(c))))) : null, note('Szimulált események.'));
}
