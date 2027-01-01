/**
 * Kapcsolati háló: csomópontok és élek a játék állapotából, három szinten (politikusok, pártok, országok).
 * Tiszta függvények: a világot nem módosítják, megjelenítést nem tartalmaznak.
 *
 * Eredet: ami a kezdőnapon érvényes, forrásból ismert szerkezeti tény (párttagság, kormánytagság, szervezeti tagság, hatályos megállapodás,
 * érvényben lévő szankció), az doc jelölést kap. Minden más (viszonyszám, vita, a játékban kötött megállapodás, a játékban alakult kormány)
 * a szimulációban keletkezett vagy játékparaméter.
 *
 * Valós személyek: két dokumentált személy között a háló csak szerkezeti kapcsolatot mutat (párt, kormány). Személyes viszony csak akkor
 * lehet él, ha legalább az egyik fél kitalált szereplő vagy a játékos saját karaktere; valós személyt érintő élnél az indoklás nem idéz
 * játékbeli emléket.
 */
import type { Actor, Nation, Party, World } from '../world/types.ts';
import { relate } from '../actors/create.ts';
import { relation } from '../world/diplomacy.ts';
import { officeDay } from '../world/chronicle.ts';
import { ROW } from '../world/data.ts';
import { iso, ymd } from '../core/calendar.ts';
import { inYear } from '../i18n/hungarian.ts';
import { personIn } from '../people/seed.ts';
import { recordsUntil } from '../people/db.ts';
import { SEED } from '../diplomacy/seed.ts';

export type Level = 'ppl' | 'party' | 'world';
export type EdgeKind =
  | 'member' | 'lead' | 'gov' | 'past' | 'rapport' | 'you'
  | 'coal' | 'prel' | 'vote' | 'line'
  | 'org' | 'cand' | 'fta' | 'coop' | 'sanc' | 'disp' | 'war' | 'crel' | 'trade';
/** Az él családja a megjelenítéshez: szerkezeti (semleges), előjeles (együttműködés vagy szembenállás), leszármazás (irányított). */
export type Family = 'struct' | 'sign' | 'line';
export interface KindInfo { hu: string; fam: Family; /** alapból látszik-e */ def: boolean; /** vonzás az elrendezésben (előjeles élnél az érték előjelével szorozva) */ pull: number; /** rögzített előjel: 1 együttműködés, −1 szembenállás */ sign?: 1 | -1; dir?: boolean; about: string }
export const KINDS: Record<EdgeKind, KindInfo> = {
  member: { hu: 'párttagság', fam: 'struct', def: true, pull: 0.9, about: 'A szereplő a párt politikusa.' },
  lead: { hu: 'pártvezetés', fam: 'struct', def: true, pull: 1.2, about: 'A szereplő a párt vezetője.' },
  gov: { hu: 'kormánytagság', fam: 'struct', def: true, pull: 0.45, about: 'A kormányfő és a kabinet tagjai.' },
  past: { hu: 'dokumentált kormányzati kapcsolat', fam: 'struct', def: true, pull: 0.3, about: 'Forrásból ismert tény a kezdőnapig: a szereplő a másik miniszterelnöksége idején volt miniszter.' },
  rapport: { hu: 'személyes viszony', fam: 'sign', def: true, pull: 0.5, about: 'A játék eseményeiből kialakult viszony. Két valós személy között a háló nem mutat ilyet.' },
  you: { hu: 'viszony hozzád', fam: 'sign', def: true, pull: 0.6, about: 'A szereplő viszonya a saját karakteredhez, ahogy az adatlapján is áll.' },
  coal: { hu: 'koalíció', fam: 'struct', def: true, pull: 1.3, about: 'A kormányt alkotó pártok.' },
  prel: { hu: 'pártközi viszony', fam: 'sign', def: true, pull: 0.8, about: 'A két párt egymásról alkotott képének átlaga; játékparaméter, amelyet a játék eseményei alakítanak.' },
  vote: { hu: 'szavazási egyezés', fam: 'sign', def: false, pull: 0.8, about: 'Az elmúlt négy év parlamenti szavazásain mennyiszer szavazott azonosan a két párt.' },
  line: { hu: 'leszármazás', fam: 'line', def: true, pull: 0.6, dir: true, about: 'Szakadás vagy egyesülés a játék során.' },
  org: { hu: 'szervezeti tagság', fam: 'struct', def: true, pull: 0.75, about: 'Az ország a szervezet tagja.' },
  cand: { hu: 'uniós csatlakozási folyamat', fam: 'struct', def: true, pull: 0.4, dir: true, about: 'Az ország felvételét kérte az Európai Unióba: kérelmező, tagjelölt vagy már tárgyal.' },
  fta: { hu: 'szabadkereskedelmi megállapodás', fam: 'sign', def: true, pull: 0.45, sign: 1, about: 'Hatályos szabadkereskedelmi megállapodás.' },
  coop: { hu: 'együttműködési megállapodás', fam: 'sign', def: false, pull: 0.25, sign: 1, about: 'Hatályos kétoldalú együttműködési megállapodás.' },
  sanc: { hu: 'szankció', fam: 'sign', def: true, pull: 0.35, sign: -1, dir: true, about: 'Érvényben lévő szankciós rendszer; a nyíl a célországra mutat.' },
  disp: { hu: 'diplomáciai vita', fam: 'sign', def: true, pull: 0.25, sign: -1, about: 'Nyitott kétoldalú vita.' },
  war: { hu: 'fegyveres konfliktus', fam: 'sign', def: true, pull: 0.45, sign: -1, about: 'Folyamatban lévő fegyveres konfliktus.' },
  crel: { hu: 'kétoldalú viszony', fam: 'sign', def: true, pull: 0.5, about: 'A két ország viszonyszáma. Az országunk viszonyai a jó és a rossz szinttől látszanak; a többi pár közül a rossz viszonyok, a jók közül azok, amelyeket közös szervezeti tagság nem magyaráz.' },
  trade: { hu: 'fő kereskedelmi partner', fam: 'struct', def: false, pull: 0.3, dir: true, about: 'Az ország kivitelének egyik legnagyobb célpiaca.' },
};
export const LEVEL_KINDS: Record<Level, EdgeKind[]> = {
  ppl: ['member', 'lead', 'gov', 'past', 'rapport', 'you'],
  party: ['coal', 'prel', 'vote', 'line'],
  world: ['org', 'cand', 'fta', 'coop', 'sanc', 'disp', 'war', 'crel', 'trade'],
};
export const SCOPES: Record<Level, [string, string][]> = {
  ppl: [['core', 'A politika csúcsa'], ['all', 'Minden szereplő'], ['me', 'Az én kapcsolataim']],
  party: [['now', 'Működő pártok'], ['hist', 'Megszűnt pártokkal']],
  world: [['ego', 'Az országunk környezete'], ['eu', 'Az Európai Unió és a jelöltek'], ['big', 'A húsz legnagyobb gazdaság'], ['hot', 'Feszültséggócok']],
};

export type NodeKind = 'person' | 'party' | 'country' | 'org';
export interface NNode {
  id: string; kind: NodeKind; label: string; /** másodlagos sor: szerep, pártnév, földrész */ sub: string; /** 0…1, a csomópont mérete */ size: number;
  /** a kapcsolódó párt, ország vagy szereplő azonosítója az adatlap megnyitásához */ ref: string; /** csoport az elrendezéshez */ group: string; color?: string;
  /** dokumentált valós személy vagy a kezdőnapon létező szervezet, párt, ország */ real?: boolean; /** valós személy azonosítója az adatbázisban (arckép, adatlap) */ q?: string; you?: boolean; /** megszűnt párt */ gone?: boolean; /** kormányon van */ gov?: boolean;
  /** ország: viszony a játszott országhoz (−100…100) */ rel?: number; /** egy szám a táblázathoz és a tooltiphez (mandátum, GDP) */ stat?: string;
}
export interface NEdge { a: string; b: string; kind: EdgeKind; /** előjeles élnél −1…1, szerkezetinél 0…1 */ v: number; why: string; /** dokumentált kezdőnapi tény */ doc?: boolean }
export interface Graph { level: Level; scope: string; nodes: NNode[]; edges: NEdge[] }
export interface GraphOpt { scope?: string; kinds?: Iterable<EdgeKind>; /** a kapcsolat nélküli szereplők, országok és szervezetek is maradjanak a hálóban (alapból kimaradnak; a pártok mindig látszanak) */ lone?: boolean }

/** A viszony szava: ugyanazok a küszöbök a felület minden pontján. */
export const relWord = (v: number): string => (v > 55 ? 'szövetséges' : v > 25 ? 'jó' : v > 8 ? 'kedvező' : v > -8 ? 'semleges' : v > -25 ? 'hűvös' : v > -55 ? 'rossz' : 'ellenséges');
const clamp = (x: number, a: number, b: number): number => Math.max(a, Math.min(b, x));
const year = (d: number): number => ymd(d).y;
const cap = (s: string): string => (s ? s[0].toUpperCase() + s.slice(1) : s);
const hu = (id: string): string => ROW.get(id)?.hu ?? id;
const pid = (id: string): string => 'p:' + id;
const cid = (id: string): string => 'c:' + id;
const oid = (id: string): string => 'o:' + id;

// ---------------------------------------------------------------- politikusok
/** A párt a kezdőnap óta ugyanaz a szervezet: nem a játékban alakult, nem szakadásból jött létre, és nem olvadt bele másik párt. */
export const asAtStart = (w: World, P: Party): boolean => !P.from && P.founded <= year(w.start) && !w.nation.parties.some((q) => q.into === P.id);
const RAPPORT_MIN = 18, PAST_MIN = 60;
const daysBetween = (a: string, b: string): number => (Date.parse(b) - Date.parse(a)) / 864e5;
/** A szereplő súlya a hálóban: tisztség, ismertség. */
function weightOf(n: Nation, a: Actor, me: string | undefined): number {
  const g = n.government; let s = 0.18 + 0.4 * a.fame;
  if (g?.pm === a.id) s = 1; else if (n.president?.actor === a.id) s = Math.max(s, 0.8);
  if (n.parties.some((p) => p.active && p.leader === a.id)) s = Math.max(s, 0.78);
  if (g?.ministers.some((m) => m.actor === a.id)) s = Math.max(s, 0.6);
  if (n.parties.some((p) => p.active && p.factions.some((f) => f.head === a.id))) s = Math.max(s, 0.46);
  if (a.kind === 'institution') s = Math.max(s, 0.42);
  if (a.id === me) s = Math.max(s, 0.7);
  return clamp(s, 0.1, 1);
}
/** Két szereplő személyes viszonya a hálóhoz: csak ha a játékban történt köztük valami (van rögzített érték), és nem mindketten valós személyek. */
function rapport(a: Actor, b: Actor): number | null {
  if (a.q && b.q) return null;
  if (a.rel[b.id] === undefined && b.rel[a.id] === undefined) return null;
  return (relate(a, b) + relate(b, a)) / 2;
}
function memoryOf(a: Actor, b: Actor): string {
  if (a.q || b.q) return 'a játék eseményeiből számolt viszony';
  const m = [...a.mem.filter((x) => x.who === b.id), ...b.mem.filter((x) => x.who === a.id)].sort((x, y) => y.day - x.day)[0];
  return m ? `legutóbbi közös emlék: ${m.kind} (${year(m.day)})` : 'a játék eseményeiből számolt viszony';
}
function peopleGraph(w: World, scope: string): Graph {
  const n = w.nation, g = n.government, me = w.player?.actor, ME = me ? n.actors[me] : undefined;
  const all = Object.values(n.actors).filter((a) => a.active), wt = new Map(all.map((a) => [a.id, weightOf(n, a, me)]));
  const office = (a: Actor): boolean => g?.pm === a.id || n.president?.actor === a.id || !!g?.ministers.some((m) => m.actor === a.id) || n.parties.some((p) => p.active && (p.leader === a.id || p.factions.some((f) => f.head === a.id))) || a.kind === 'institution' || a.id === me;
  let pick: Actor[];
  if (scope === 'me' && ME) {
    const near = all.filter((a) => a.id !== ME.id && (Math.abs(relate(a, ME)) >= RAPPORT_MIN || (!!ME.party && a.party === ME.party && office(a)) || g?.pm === a.id)).sort((x, y) => Math.abs(relate(y, ME)) - Math.abs(relate(x, ME)) || (x.id < y.id ? -1 : 1));
    pick = [ME, ...near.slice(0, 40)];
  } else if (scope === 'all') pick = [...all].sort((x, y) => wt.get(y.id)! - wt.get(x.id)! || (x.id < y.id ? -1 : 1)).slice(0, 96);
  else { const top = all.filter(office), rest = all.filter((a) => !office(a)).sort((x, y) => y.fame - x.fame || (x.id < y.id ? -1 : 1)); pick = [...top, ...rest.slice(0, Math.max(0, 46 - top.length))]; }
  const inSet = new Set(pick.map((a) => a.id)), parties = new Map<string, Party>(); for (const a of pick) { const P = a.party ? n.parties.find((p) => p.id === a.party && p.active) : undefined; if (P) parties.set(P.id, P); }
  const seats = (p: string): number => { let s = 0; for (const m of n.mps) if (m.party === p) s++; return s; }, total = Math.max(1, n.mps.length);
  const nodes: NNode[] = [], edges: NEdge[] = [];
  for (const P of [...parties.values()].sort((x, y) => (x.id < y.id ? -1 : 1))) nodes.push({ id: pid(P.id), kind: 'party', label: P.short, sub: P.name, size: clamp(0.35 + Math.sqrt(seats(P.id) / total) * 0.7, 0.3, 1), ref: P.id, group: P.id, color: P.color, gov: !!g?.parties.includes(P.id), real: asAtStart(w, P), stat: `${seats(P.id)} mandátum` });
  const changedLead = new Set((n.chron ?? []).filter((c) => c.kind === 'leader' && c.party).map((c) => c.party!)), moved = new Set((n.chron ?? []).filter((c) => c.kind === 'defect').flatMap((c) => c.actors ?? []));
  for (const a of pick) {
    const P = a.party ? parties.get(a.party) : undefined, fac = P?.factions.find((f) => f.head === a.id);
    nodes.push({ id: a.id, kind: 'person', label: a.name, sub: cap(a.role) + (P ? ` · ${P.short}` : ''), size: wt.get(a.id)!, ref: a.id, group: P?.id ?? 'k:' + a.kind, color: P?.color, real: !!a.q, q: a.q || undefined, you: a.id === me, gov: g?.pm === a.id || !!g?.ministers.some((m) => m.actor === a.id) });
    if (P) {
      const leads = P.leader === a.id;
      const doc = !!a.q && !moved.has(a.id) && (!leads || !changedLead.has(P.id)) && asAtStart(w, P);
      edges.push({ a: a.id, b: pid(P.id), kind: leads ? 'lead' : 'member', v: leads ? 1 : 0.5, why: leads ? (doc ? 'a párt vezetője a kezdőnapon is' : 'a párt vezetője') : doc ? 'a párt politikusa a kezdőnapon is' : fac && !a.q ? `a(z) „${fac.name}” platform vezetője` : 'a párt politikusa', doc });
    }
  }
  if (g && inSet.has(g.pm)) for (const m of g.ministers) if (m.actor !== g.pm && inSet.has(m.actor)) edges.push({ a: g.pm, b: m.actor, kind: 'gov', v: 0.6, why: `${m.title ?? 'miniszter'}, ${officeDay(w, m.since) === null ? 'már a kezdőnapon is' : `${year(m.since)} óta`}`, doc: g.since <= w.start && m.since <= w.start && !!n.actors[g.pm]?.q && !!n.actors[m.actor]?.q });
  // dokumentált közös múlt: csak a kezdőnap előtti, forrásból ismert tisztségekből
  const day0 = iso(w.start), recs = new Map(pick.filter((a) => a.q).map((a) => [a.id, recordsUntil(personIn(w.scenario, a.q) ?? { q: '', n: '', o: [] }, day0)])), nowGov = new Set(edges.filter((e) => e.kind === 'gov').map((e) => e.a + '|' + e.b));
  for (const pm of pick) for (const r of recs.get(pm.id) ?? []) {
    if (r[0] !== 'pm') continue; const p0 = r[1], p1 = r[2] && r[2] < day0 ? r[2] : day0;
    for (const m of pick) {
      if (m.id === pm.id || nowGov.has(pm.id + '|' + m.id)) continue; let best: [string, string] | null = null;
      for (const x of recs.get(m.id) ?? []) {
        if (x[0] !== 'min' && x[0] !== 'dpm') continue; const a0 = x[1] > p0 ? x[1] : p0, x1 = x[2] && x[2] < day0 ? x[2] : day0, a1 = x1 < p1 ? x1 : p1;
        if (daysBetween(a0, a1) < PAST_MIN) continue; // néhány napos átfedés (ügyvezető kormány az átadásig) nem közös kormányzás
        const open = !x[2] && !r[2], span = open ? `${a0.slice(0, 4)} óta (a játék kezdőnapján is)` : a0.slice(0, 4) === a1.slice(0, 4) ? inYear(+a0.slice(0, 4)) : `${a0.slice(0, 4)}–${a1.slice(0, 4)} között`;
        if (!best || a1.localeCompare(best[0]) > 0) best = [a1, `${String(x[3] ?? (x[0] === 'dpm' ? 'miniszterelnök-helyettes' : 'miniszter'))} ${span}, ${pm.name} miniszterelnöksége idején`];
      }
      if (best && !edges.some((e) => e.kind === 'past' && e.a === pm.id && e.b === m.id)) edges.push({ a: pm.id, b: m.id, kind: 'past', v: 0.4, why: best[1], doc: true });
    }
  }
  for (let i = 0; i < pick.length; i++) for (let j = i + 1; j < pick.length; j++) {
    const a = pick[i], b = pick[j]; if (a.id === me || b.id === me) continue;
    const v = rapport(a, b); if (v === null || Math.abs(v) < RAPPORT_MIN) continue;
    edges.push({ a: a.id, b: b.id, kind: 'rapport', v: clamp(v / 100, -1, 1), why: `${relWord(v)} (${Math.round(v)}); ${memoryOf(a, b)}` });
  }
  if (ME && inSet.has(ME.id)) for (const a of pick) {
    if (a.id === ME.id) continue; const v = relate(a, ME); if (Math.abs(v) < RAPPORT_MIN) continue;
    edges.push({ a: a.id, b: ME.id, kind: 'you', v: clamp(v / 100, -1, 1), why: `${relWord(v)} (${Math.round(v)})` });
  }
  return { level: 'ppl', scope, nodes, edges };
}

// ---------------------------------------------------------------- pártok
/** Szavazási egyezés: az elmúlt négy év lezárt szavazásain a két párt többségi álláspontja megegyezett-e. [azonos, összes] */
export function coVote(w: World, a: string, b: string): [number, number] {
  let same = 0, tot = 0; const since = w.day - 1461;
  for (const bill of w.nation.bills) {
    const v = bill.votes; if (!v || bill.day < since) continue; const x = v.byParty[a], y = v.byParty[b]; if (!x || !y || x[0] + x[1] + x[2] === 0 || y[0] + y[1] + y[2] === 0) continue;
    const side = (t: [number, number, number]): number => (t[0] > t[1] && t[0] >= t[2] ? 1 : t[1] > t[0] && t[1] >= t[2] ? -1 : 0);
    tot++; if (side(x) === side(y)) same++;
  }
  return [same, tot];
}
function partyGraph(w: World, scope: string): Graph {
  const n = w.nation, g = n.government, total = Math.max(1, n.mps.length), seats = (p: string): number => { let s = 0; for (const m of n.mps) if (m.party === p) s++; return s; };
  const active = n.parties.filter((p) => p.active), ids = new Set(active.map((p) => p.id));
  // megszűnt párt csak akkor kerül a hálóba, ha leszármazási szál köti egy működőhöz (vagy a nézet kéri)
  const gone = n.parties.filter((p) => !p.active && (scope === 'hist' || (p.into && ids.has(p.into)) || active.some((q) => q.from === p.id)));
  const nodes: NNode[] = [], edges: NEdge[] = [], y0 = year(w.start);
  for (const P of [...active, ...gone]) nodes.push({ id: pid(P.id), kind: 'party', label: P.short, sub: P.name, size: P.active ? clamp(0.3 + Math.sqrt(seats(P.id) / total) * 0.9, 0.3, 1) : 0.28, ref: P.id, group: P.active ? (g?.parties.includes(P.id) ? 'gov' : 'opp') : 'gone', color: P.color, gov: !!g?.parties.includes(P.id), gone: !P.active, real: P.active ? asAtStart(w, P) : !P.from && P.founded <= y0, stat: P.active ? `${seats(P.id)} mandátum, ${(100 * (n.support[P.id] ?? 0)).toFixed(0)}% támogatottság` : `megszűnt${P.ended ? ` ${inYear(year(P.ended))}` : ''}` });
  if (g) for (let i = 0; i < g.parties.length; i++) for (let j = i + 1; j < g.parties.length; j++) if (ids.has(g.parties[i]) && ids.has(g.parties[j])) edges.push({ a: pid(g.parties[i]), b: pid(g.parties[j]), kind: 'coal', v: 1, why: `a(z) ${g.no}. kormány koalíciós partnerei${officeDay(w, g.since) === null ? ', már a kezdőnapon is' : ` ${year(g.since)} óta`}`, doc: g.since <= w.start });
  for (let i = 0; i < active.length; i++) for (let j = i + 1; j < active.length; j++) {
    const A = active[i], B = active[j], v = ((A.relations[B.id] ?? 0) + (B.relations[A.id] ?? 0)) / 2;
    if (Math.abs(v) >= 8) edges.push({ a: pid(A.id), b: pid(B.id), kind: 'prel', v: clamp(v / 100, -1, 1), why: `${relWord(v)} (${Math.round(v)})` });
    const [same, tot] = coVote(w, A.id, B.id); if (tot >= 5) { const k = (2 * same) / tot - 1; if (Math.abs(k) >= 0.2) edges.push({ a: pid(A.id), b: pid(B.id), kind: 'vote', v: k, why: `${tot} szavazásból ${same} alkalommal szavaztak azonosan az elmúlt négy évben` }); }
  }
  const has = new Set(nodes.map((x) => x.id));
  for (const P of n.parties) {
    if (P.from && has.has(pid(P.from)) && has.has(pid(P.id))) edges.push({ a: pid(P.from), b: pid(P.id), kind: 'line', v: 0.6, why: `kivált belőle${P.founded ? ` ${inYear(P.founded)}` : ''}` });
    if (P.into && has.has(pid(P.into)) && has.has(pid(P.id))) edges.push({ a: pid(P.id), b: pid(P.into), kind: 'line', v: 0.6, why: `beolvadt${P.ended ? ` ${inYear(year(P.ended))}` : ''}` });
  }
  return { level: 'party', scope, nodes, edges };
}

// ---------------------------------------------------------------- országok
const HUBS: [string, string][] = [['EU', 'Európai Unió'], ['NATO', 'NATO'], ['BRICS', 'BRICS'], ['Mercosur', 'Mercosur'], ['ASEAN', 'ASEAN'], ['GCC', 'Öböl-menti Együttműködés'], ['CSTO', 'KBSZSZ'], ['G-7', 'G7']];
const P5 = ['USA', 'CHN', 'RUS', 'GBR', 'FRA'], CREL_OWN = 25, CREL_OTHER = 55, CREL_BAD = 40, CREL_MAX = 24;
const CAND = ['kérelmező', 'tagjelölt', 'csatlakozási tárgyalásokat folytat'];
const LVL = ['', 'célzott', 'ágazati', 'átfogó'], STAGE = ['', 'jegyzékváltás', 'a nagykövet hazarendelése', 'gazdasági ellenlépések'], WHY: Record<string, string> = { war: 'fegyveres támadás', coup: 'erőszakos hatalomváltás', dispute: 'elmérgesedett vita' };
function worldScope(w: World, scope: string): string[] {
  const C = w.countries, I = w.intl, f = w.focus, ok = (id: string): boolean => !!C[id];
  const byGdp = Object.values(C).sort((x, y) => y.eco.gdp - x.eco.gdp || (x.id < y.id ? -1 : 1)).map((c) => c.id);
  if (scope === 'eu') return [...new Set([...Object.values(C).filter((c) => c.orgs.includes('EU')).map((c) => c.id), ...Object.keys(I?.eu.cand ?? {}).filter(ok), f])];
  if (scope === 'big') return [...new Set([...byGdp.slice(0, 20), f])];
  if (scope === 'hot') {
    const n = new Map<string, number>(), add = (id: string, k = 1): void => { if (ok(id)) n.set(id, (n.get(id) ?? 0) + k); };
    for (const x of w.wars) if (x.intensity > 0) { add(x.a, 3); add(x.b, 3); }
    for (const s of I?.sanctions ?? []) if (!s.ended) { add(s.on, 2); if (s.by !== 'EU') add(s.by, 1); }
    for (const d of I?.disputes ?? []) if (!d.over) { add(d.a, d.st); add(d.b, d.st); }
    const l = [...n.entries()].sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1)).slice(0, 34).map((x) => x[0]); return l.length ? [...new Set([...l, f])] : [...new Set([...byGdp.slice(0, 12), f])];
  }
  const me = C[f], rel = Object.keys(C).filter((id) => id !== f).map((id) => [id, relation(w, f, id)] as [string, number]).sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1));
  const mine = [...(I?.sanctions ?? []).filter((s) => !s.ended && (s.on === f || s.by === f)).flatMap((s) => [s.on, s.by]), ...(I?.disputes ?? []).filter((d) => !d.over && (d.a === f || d.b === f)).flatMap((d) => [d.a, d.b]), ...w.wars.filter((x) => x.intensity > 0 && (x.a === f || x.b === f)).flatMap((x) => [x.a, x.b])];
  return [...new Set([f, ...(me?.partners ?? []).slice(0, 10).map((p) => p[0]), ...rel.slice(0, 5).map((x) => x[0]), ...rel.slice(-5).map((x) => x[0]), ...P5, ...mine])].filter(ok).slice(0, 32);
}
function worldGraph(w: World, scope: string): Graph {
  const C = w.countries, I = w.intl, f = w.focus, ids = worldScope(w, scope), S = new Set(ids), maxG = Math.max(1, ...ids.map((id) => C[id].eco.gdp));
  const nodes: NNode[] = [], edges: NEdge[] = [], hubs = new Set<string>();
  for (const id of ids) { const c = C[id], r = id === f ? 0 : relation(w, f, id); nodes.push({ id: cid(id), kind: 'country', label: hu(id), sub: ROW.get(id)?.cont ?? '', size: clamp(0.22 + 0.78 * Math.sqrt(c.eco.gdp / maxG), 0.22, 1), ref: id, group: c.orgs.includes('EU') ? 'EU' : c.orgs.includes('NATO') ? 'NATO' : ROW.get(id)?.cont ?? 'x', real: true, you: id === f, rel: r, stat: `GDP ${c.eco.gdp >= 100 ? Math.round(c.eco.gdp) : c.eco.gdp.toFixed(1)} Mrd $` }); }
  // szervezetek csomópontként: a tagság egy él, nem páronkénti hálózat
  const brics0 = new Set(SEED.brics.map((x) => x.id));
  for (const [org, name] of HUBS) {
    const mem = ids.filter((id) => C[id].orgs.includes(org)); if (mem.length < 2 || (mem.length === ids.length && scope !== 'eu')) continue;
    hubs.add(org); nodes.push({ id: oid(org), kind: 'org', label: name, sub: 'nemzetközi szervezet', size: 0.5, ref: org, group: org, real: true, stat: `${Object.values(C).filter((c) => c.orgs.includes(org)).length} tag a világban` });
    for (const id of mem) { const joined = (org === 'EU' && I?.eu.cand[id]?.st === 3) || (org === 'BRICS' && !brics0.has(id)); edges.push({ a: cid(id), b: oid(org), kind: 'org', v: 0.5, why: joined ? `a játék során csatlakozott${org === 'EU' ? ` (${year(I!.eu.cand[id].since)})` : ''}` : 'tag a kezdőnapon', doc: !joined }); }
  }
  // uniós csatlakozási folyamat: a jelölt a szervezet csomópontjához kötődik, a lépcső az indoklásban áll
  if (hubs.has('EU')) for (const id of ids) {
    const x = I?.eu.cand[id]; if (!x || x.st >= 3 || C[id].orgs.includes('EU')) continue;
    edges.push({ a: cid(id), b: oid('EU'), kind: 'cand', v: 0.2 + 0.1 * x.st, why: `${CAND[x.st] ?? 'kérelmező'} ${year(x.since)} óta${x.st === 2 ? `, a tárgyalások ${Math.round(x.prog * 100)}%-a lezárult` : ''}${(x.wait ?? 0) > w.day ? '; a folyamat áll' : ''}${x.u ? ' (bizonytalan adat)' : ''}`, doc: !!x.doc && !x.u });
  }
  const end = (x: string): string | null => (x === 'EU' ? (hubs.has('EU') ? oid('EU') : null) : S.has(x) ? cid(x) : null);
  for (const p of I?.pacts ?? []) {
    if (p.st !== 'force' || p.multi) continue; const a = end(p.a), b = end(p.b); if (!a || !b || a === b) continue;
    edges.push({ a, b, kind: p.kind === 'fta' ? 'fta' : 'coop', v: p.kind === 'fta' ? 0.7 : 0.4, why: `${p.name ?? (p.kind === 'fta' ? 'szabadkereskedelmi megállapodás' : `együttműködés: ${p.topic ?? ''}`)}${p.force ? `, hatályos ${year(p.force)} óta` : ''}`, doc: !!p.doc });
  }
  for (const s of I?.sanctions ?? []) { if (s.ended) continue; const a = end(s.by), b = end(s.on); if (!a || !b) continue; edges.push({ a, b, kind: 'sanc', v: -clamp(s.lvl / 3, 0.33, 1), why: `${LVL[s.lvl] ?? ''} szankciók ${year(s.since)} óta; ok: ${WHY[s.why] ?? s.why}`, doc: !!s.doc }); }
  for (const d of I?.disputes ?? []) { if (d.over || !S.has(d.a) || !S.has(d.b)) continue; edges.push({ a: cid(d.a), b: cid(d.b), kind: 'disp', v: -clamp(d.st / 3, 0.33, 1), why: `${STAGE[d.st] ?? 'vita'}; tárgya ${d.what}` }); }
  for (const x of w.wars) { if (x.intensity <= 0 || !S.has(x.a) || !S.has(x.b)) continue; edges.push({ a: cid(x.a), b: cid(x.b), kind: 'war', v: -1, why: `fegyveres konfliktus ${year(x.since)} óta`, doc: x.since <= w.start }); }
  // viszonyszám: az országunk viszonyai a „jó” és a „rossz” szinttől; a többi pár közül a rossz viszonyok, a jók közül csak azok,
  // amelyeket közös szervezeti tagság nem magyaráz (két uniós tagállam jó viszonya a tagságból is látszik)
  const mine: NEdge[] = [], strong: NEdge[] = [], bloc = (a: string, b: string): boolean => [...hubs].some((o) => C[a].orgs.includes(o) && C[b].orgs.includes(o));
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const v = relation(w, ids[i], ids[j]), own = ids[i] === f || ids[j] === f; if (own ? Math.abs(v) < CREL_OWN : v > -CREL_BAD && (v < CREL_OTHER || bloc(ids[i], ids[j]))) continue;
    (own ? mine : strong).push({ a: cid(own ? f : ids[i]), b: cid(own ? (ids[i] === f ? ids[j] : ids[i]) : ids[j]), kind: 'crel', v: clamp(v / 100, -1, 1), why: `${relWord(v)} (${Math.round(v)})` });
  }
  edges.push(...mine, ...strong.sort((x, y) => Math.abs(y.v) - Math.abs(x.v) || (x.a + x.b < y.a + y.b ? -1 : 1)).slice(0, CREL_MAX));
  for (const id of ids) for (const [to, share] of (C[id].partners ?? []).filter((p) => S.has(p[0])).slice(0, 2)) edges.push({ a: cid(id), b: cid(to), kind: 'trade', v: clamp(share * 2, 0.15, 1), why: `a kivitel ${(100 * share).toFixed(0)} százaléka ide irányul (kiinduló adat)`, doc: true });
  return { level: 'world', scope, nodes, edges };
}

/** A háló a játék állapotából. A kinds megadásával csak a kért élfajták maradnak; alapból a szint alapértelmezett élei. */
export function graphOf(w: World, level: Level, opt: GraphOpt = {}): Graph {
  const scopes = SCOPES[level].map((x) => x[0]), scope = opt.scope && scopes.includes(opt.scope) && !(level === 'ppl' && opt.scope === 'me' && !w.player) ? opt.scope : scopes[0];
  const g = level === 'ppl' ? peopleGraph(w, scope) : level === 'party' ? partyGraph(w, scope) : worldGraph(w, scope);
  const keep = new Set<EdgeKind>(opt.kinds ?? LEVEL_KINDS[level].filter((k) => KINDS[k].def));
  g.edges = g.edges.filter((e) => keep.has(e.kind) && e.a !== e.b && Number.isFinite(e.v));
  if (!opt.lone) { const used = new Set(g.edges.flatMap((e) => [e.a, e.b])); g.nodes = g.nodes.filter((n) => used.has(n.id) || n.you || n.kind === 'party'); }
  return g;
}
/** Hány él van fajtánként a teljes (szűretlen) hálóban: a szűrők feliratához. */
export function kindCounts(w: World, level: Level, scope?: string): Partial<Record<EdgeKind, number>> {
  const g = graphOf(w, level, { scope, kinds: LEVEL_KINDS[level] }), out: Partial<Record<EdgeKind, number>> = {}; for (const e of g.edges) out[e.kind] = (out[e.kind] ?? 0) + 1; return out;
}
/** Egy csomópont kapcsolatai erősség szerint. */
export function tiesOf(g: Graph, id: string): { e: NEdge; other: NNode }[] {
  const by = new Map(g.nodes.map((x) => [x.id, x])); return g.edges.filter((e) => e.a === id || e.b === id).map((e) => ({ e, other: by.get(e.a === id ? e.b : e.a)! })).filter((x) => x.other).sort((x, y) => Math.abs(y.e.v) - Math.abs(x.e.v));
}
/** Az él előjele a megjelenítéshez: 1 együttműködés, −1 szembenállás, 0 szerkezeti. */
export const signOf = (e: NEdge): number => { const k = KINDS[e.kind]; return k.fam !== 'sign' ? 0 : k.sign ?? (e.v >= 0 ? 1 : -1); };

// ---------------------------------------------------------------- elrendezés
export type Pos = Record<string, [number, number]>;
/** Szövegből képzett, mindig azonos álvéletlen szám (0…1): az elrendezés így megismételhető. */
const hash01 = (s: string, salt = 0): number => { let h = 2166136261 ^ salt; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; return (h >>> 0) / 4294967296; };
/**
 * Erővezérelt elrendezés rögzített lépésszámmal. A csoportok (párt, tömb) egy kör mentén indulnak, a szerkezeti és a jó viszonyt jelző élek húznak,
 * a szembenállást jelzők taszítanak. Korábbi elrendezésből indítva (prev) a meglévő csomópontok alig mozdulnak el.
 * Az eredmény 0 és 1 közé igazított koordináta; azonos bemenetre mindig azonos.
 */
export function layout(g: Graph, prev?: Pos, iters?: number): Pos {
  const N = g.nodes.length, out: Pos = {}; if (!N) return out; if (N === 1) { out[g.nodes[0].id] = [0.5, 0.5]; return out; }
  const idx = new Map(g.nodes.map((n, i) => [n.id, i])), groups = [...new Set(g.nodes.map((n) => n.group))].sort(), X = new Float64Array(N), Y = new Float64Array(N);
  const known = prev ? g.nodes.filter((n) => prev[n.id]).length : 0, warm = known >= N * 0.6;
  g.nodes.forEach((n, i) => {
    const p = prev?.[n.id]; if (p && warm) { X[i] = p[0] - 0.5; Y[i] = p[1] - 0.5; return; }
    const gi = groups.indexOf(n.group), ang = (2 * Math.PI * gi) / groups.length + (hash01(n.id, 1) - 0.5) * 0.9, rad = (groups.length > 1 ? 0.3 : 0.12) * (n.kind === 'person' || n.kind === 'country' ? 0.75 + 0.5 * hash01(n.id, 2) : 0.55);
    X[i] = Math.cos(ang) * rad; Y[i] = Math.sin(ang) * rad;
  });
  // a sok kapcsolatú csomópont (párt, szervezet, kormányfő) élei gyengébben húznak, különben a tagok rázsúfolódnak
  const dg = new Map<string, number>(); for (const e of g.edges) { dg.set(e.a, (dg.get(e.a) ?? 0) + 1); dg.set(e.b, (dg.get(e.b) ?? 0) + 1); }
  const E = g.edges.map((e) => { const k = KINDS[e.kind], s = k.fam === 'sign' ? (k.sign ?? (e.v >= 0 ? 1 : -1)) : 1, hub = Math.max(dg.get(e.a) ?? 1, dg.get(e.b) ?? 1); return [idx.get(e.a)!, idx.get(e.b)!, (k.pull * s * (k.fam === 'sign' ? Math.max(0.3, Math.abs(e.v)) : 1)) / (s > 0 ? Math.pow(hub, 0.45) : 1)] as [number, number, number]; }).filter((e) => e[0] !== undefined && e[1] !== undefined);
  const k = 0.9 / Math.sqrt(N), steps = iters ?? (warm ? 90 : 340), DX = new Float64Array(N), DY = new Float64Array(N);
  for (let it = 0; it < steps; it++) {
    const t = (warm ? 0.012 : 0.09) * (1 - it / steps) + 0.0015; DX.fill(0); DY.fill(0);
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
      let dx = X[i] - X[j], dy = Y[i] - Y[j], d2 = dx * dx + dy * dy; if (d2 < 1e-9) { dx = (hash01(g.nodes[i].id, j) - 0.5) * 1e-3; dy = (hash01(g.nodes[j].id, i) - 0.5) * 1e-3; d2 = dx * dx + dy * dy; }
      const d = Math.sqrt(d2), fr = ((k * k) / d2) * (1 + 0.9 * (g.nodes[i].size + g.nodes[j].size)); DX[i] += dx * fr; DY[i] += dy * fr; DX[j] -= dx * fr; DY[j] -= dy * fr; void d;
    }
    for (const [a, b, wgt] of E) {
      const dx = X[a] - X[b], dy = Y[a] - Y[b], d = Math.sqrt(dx * dx + dy * dy) || 1e-6;
      if (wgt >= 0) { const f = (d / k) * wgt; DX[a] -= dx * f; DY[a] -= dy * f; DX[b] += dx * f; DY[b] += dy * f; }
      else { const f = ((k * k) / (d * d)) * -wgt * 1.6; DX[a] += dx * f; DY[a] += dy * f; DX[b] -= dx * f; DY[b] -= dy * f; }
    }
    for (let i = 0; i < N; i++) {
      DX[i] -= X[i] * 0.9; DY[i] -= Y[i] * 0.9; // gyenge húzás a közép felé: a különálló részek sem sodródnak el
      const m = Math.sqrt(DX[i] * DX[i] + DY[i] * DY[i]) || 1e-9, s = Math.min(m, t) / m; X[i] += DX[i] * s; Y[i] += DY[i] * s;
    }
  }
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (let i = 0; i < N; i++) { x0 = Math.min(x0, X[i]); x1 = Math.max(x1, X[i]); y0 = Math.min(y0, Y[i]); y1 = Math.max(y1, Y[i]); }
  const sx = x1 - x0 || 1, sy = y1 - y0 || 1; g.nodes.forEach((n, i) => { out[n.id] = [Math.round(((X[i] - x0) / sx) * 1e4) / 1e4, Math.round(((Y[i] - y0) / sy) * 1e4) / 1e4]; });
  return out;
}

// ---------------------------------------------------------------- elhelyezés a képernyőn
export interface Placed { x: number; y: number; r: number }
export interface PlaceOpt { /** nagyítás: a távolságok szorzója, a csomópontok mérete nem változik */ k?: number; /** belső margó: bal, felső, jobb, alsó */ pad?: [number, number, number, number]; narrow?: boolean; gap?: number }
/** A csomópont sugara képpontban. */
export const radiusOf = (n: NNode, narrow = false): number => Math.round(n.kind === 'person' ? (narrow ? 7 + 8 * n.size : 9 + 11 * n.size) : n.kind === 'party' ? (narrow ? 10 + 11 * n.size : 12 + 16 * n.size) : n.kind === 'country' ? (narrow ? 6 + 12 * n.size : 7 + 17 * n.size) : narrow ? 11 : 13);
/** Az elrendezés képpontokban: a 0…1 koordináták a belső téglalapra kerülnek, az egymásra csúszó csomópontok szétcsúsznak. Nagyítás nélkül minden a téglalapon belül marad. */
export function place(g: Graph, pos: Pos, W: number, H: number, o: PlaceOpt = {}): Record<string, Placed> {
  const k = o.k ?? 1, [pl, pt, pr, pb] = o.pad ?? [40, 40, 40, 40], gap = o.gap ?? 5, x0 = pl, x1 = Math.max(pl + 20, W - pr), y0 = pt, y1 = Math.max(pt + 20, H - pb), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const N = g.nodes.length, X = new Float64Array(N), Y = new Float64Array(N), R = g.nodes.map((n) => radiusOf(n, o.narrow));
  g.nodes.forEach((n, i) => { const p = pos[n.id] ?? [0.5, 0.5]; X[i] = cx + (p[0] - 0.5) * (x1 - x0 - 2 * R[i]) * k; Y[i] = cy + (p[1] - 0.5) * (y1 - y0 - 2 * R[i]) * k; });
  for (let it = 0; it < 40; it++) {
    let moved = false;
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
      let dx = X[j] - X[i], dy = Y[j] - Y[i]; const min = R[i] + R[j] + gap; let d = Math.hypot(dx, dy); if (d >= min) continue;
      if (d < 0.01) { const a = hash01(g.nodes[i].id + g.nodes[j].id) * 2 * Math.PI; dx = Math.cos(a); dy = Math.sin(a); d = 1; }
      const push = (min - d) / 2 + 0.01, ux = dx / d, uy = dy / d; X[i] -= ux * push; Y[i] -= uy * push; X[j] += ux * push; Y[j] += uy * push; moved = true;
    }
    if (k === 1) for (let i = 0; i < N; i++) { X[i] = clamp(X[i], x0 + R[i], x1 - R[i]); Y[i] = clamp(Y[i], y0 + R[i], y1 - R[i]); }
    if (!moved) break;
  }
  const out: Record<string, Placed> = {}; g.nodes.forEach((n, i) => { out[n.id] = { x: Math.round(X[i] * 10) / 10, y: Math.round(Y[i] * 10) / 10, r: R[i] }; }); return out;
}
export interface Lab { id: string; x: number; y: number; w: number; h: number; text: string; side: 'b' | 't' | 'r' | 'l'; /** kötelező felirat, amelynek nem jutott szabad hely: valamit takar, ezért hátteret kap */ over?: boolean }
export interface LabOpt { /** ezek a csomópontok mindenképp kapnak feliratot, a többiek előtt */ force?: string[]; cw?: number; lh?: number; maxW?: number; /** foglalt téglalapok (bal, felső, jobb, alsó): címdoboz, gombok, jelmagyarázat – ide felirat nem kerül */ avoid?: [number, number, number, number][] }
/**
 * Feliratok mohó elhelyezése: a fontosabb csomópont választ előbb helyet (alul, felül, jobbra, balra), és csak akkor kap feliratot,
 * ha az nem takar csomópontot vagy korábbi feliratot, és a képen belül marad. A kimaradók neve rámutatásra látszik.
 */
/** Becsült szövegszélesség képpontban: a betűk szélességi osztályai az átlagos kisbetű (cw) arányában. */
export function textW(s: string, cw = 6.3): number {
  let w = 0; for (const ch of s) w += /[iíjlI.,:;'’!|()[\] ]/.test(ch) ? 0.5 : /[ftr\-–]/.test(ch) ? 0.7 : /[MW]/.test(ch) ? 1.75 : /[mw—]/.test(ch) ? 1.5 : /[A-ZÁÉÍÓÖŐÚÜŰ]/.test(ch) ? 1.24 : /[0-9]/.test(ch) ? 1.08 : 1;
  return w * cw;
}
export function labelsFor(g: Graph, P: Record<string, Placed>, W: number, H: number, o: LabOpt = {}): Lab[] {
  const cw = o.cw ?? 6.3, lh = o.lh ?? 15, maxW = o.maxW ?? 150, force = o.force ?? [], fs = new Set(force), by = new Map(g.nodes.map((n) => [n.id, n]));
  const order = [...force.filter((id) => by.has(id) && P[id]), ...g.nodes.filter((n) => !fs.has(n.id) && P[n.id]).sort((a, b) => (b.you ? 1 : 0) - (a.you ? 1 : 0) || (b.kind !== 'person' ? 1 : 0) - (a.kind !== 'person' ? 1 : 0) || b.size - a.size || (a.id < b.id ? -1 : 1)).map((n) => n.id)];
  const boxes: [number, number, number, number][] = g.nodes.filter((n) => P[n.id]).map((n) => { const p = P[n.id]; return [p.x - p.r + 1, p.y - p.r + 1, p.x + p.r - 1, p.y + p.r - 1]; }), out: Lab[] = []; for (const b of o.avoid ?? []) boxes.push(b);
  const hit = (x: number, y: number, w: number, h: number): boolean => { for (const b of boxes) if (x < b[2] && x + w > b[0] && y < b[3] && y + h > b[1]) return true; return false; };
  for (const id of order) {
    const n = by.get(id)!, p = P[id]; if (p.x < -40 || p.x > W + 40 || p.y < -40 || p.y > H + 40) continue;
    const text = n.label, w = Math.min(maxW, Math.ceil(textW(text, cw)) + 8), h = lh;
    const cand: [number, number, Lab['side']][] = [[p.x - w / 2, p.y + p.r + 3, 'b'], [p.x - w / 2, p.y - p.r - 3 - h, 't'], [p.x + p.r + 5, p.y - h / 2, 'r'], [p.x - p.r - 5 - w, p.y - h / 2, 'l']];
    let done = false;
    for (const [x, y, side] of cand) { if (x < 2 || y < 2 || x + w > W - 2 || y + h > H - 2 || hit(x, y, w, h)) continue; out.push({ id, x, y, w, h, text, side }); boxes.push([x, y, x + w, y + h]); done = true; break; }
    if (!done && fs.has(id)) { // kötelező felirat: az a hely, ahol a legkevesebbet takar
      let best: [number, number, Lab['side']] | null = null, bo = Infinity;
      for (const [cx, cy, side] of cand) { const x = clamp(cx, 2, Math.max(2, W - 2 - w)), y = clamp(cy, 2, Math.max(2, H - 2 - h)); let ov = 0; for (const b of boxes) ov += Math.max(0, Math.min(x + w, b[2]) - Math.max(x, b[0])) * Math.max(0, Math.min(y + h, b[3]) - Math.max(y, b[1])); if (ov < bo) { bo = ov; best = [x, y, side]; } }
      if (best) { out.push({ id, x: best[0], y: best[1], w, h, text, side: best[2], ...(bo > 0 ? { over: true } : {}) }); boxes.push([best[0], best[1], best[0] + w, best[1] + h]); }
    }
  }
  return out;
}
