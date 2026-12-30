/**
 * Művészeti élet: hangversenyek, új művek, kamaraegyüttesek, nemzetközi versenyek, mesterkurzusok, és a repertoár világtrendje.
 * A szereplők maguktól lépnek fel, komponálnak és alapítanak együttest; a siker nem csak a versenyeken múlik: a koncertélet,
 * az együttesek és a művek mind növelik az ismertséget, a kapcsolatokat és az intézmény hírét.
 * A versenyek és a művek kitaláltak (a szimuláció eseményei); valós verseny, fesztivál vagy mű neve nem szerepel.
 */
import { affinity, apOf } from './adims.ts';
import { viewOf } from './prof.ts';
import { clamp, dlog, type Rng } from '../engine/index.ts';
import { MAJOR_HU, NST, SK, STYLE_HU, STYLES, TR, type Major } from './dims.ts';
import { acc, addStat, chron, inst, liveInsts, note, rngOf, shiftRel, studentsOf, teachersOf, uid, yearOf } from './core.ts';
import { concertPlan } from './finance.ts';
import { drift, examScore } from './edu.ts';
import { relation } from './context.ts';
import { surname } from './names.ts';
import type { Ensemble, Inst, MWorld, P, Work } from './types.ts';

// ---------------------------------------------------------------- repertoártrend
/** A stíluskörök súlya a közönség és a szakma érdeklődésében korszakonként (modellfeltevés a 19–21. századi hangversenyélet nagy vonalairól). */
const ERA: [number, number[]][] = [
  //        régi  klassz. romant. modern kortárs opera  nép   jazz
  [1870, [0.02, 0.27, 0.34, 0.0, 0.08, 0.26, 0.03, 0.0]],
  [1920, [0.03, 0.25, 0.32, 0.08, 0.05, 0.22, 0.04, 0.01]],
  [1960, [0.05, 0.23, 0.28, 0.13, 0.06, 0.18, 0.04, 0.03]],
  [2000, [0.1, 0.2, 0.24, 0.13, 0.08, 0.15, 0.05, 0.05]],
  [2040, [0.1, 0.18, 0.21, 0.13, 0.11, 0.14, 0.06, 0.07]],
];
export function trendAt(y: number): number[] {
  let a = ERA[0], b = ERA[ERA.length - 1]; for (let k = 0; k < ERA.length - 1; k++) if (y >= ERA[k][0]) { a = ERA[k]; b = ERA[k + 1]; }
  const t = clamp((y - a[0]) / Math.max(1, b[0] - a[0]), 0, 1), v = a[1].map((x, k) => Math.max(0.004, x + t * (b[1][k] - x))), s = v.reduce((x, c) => x + c, 0); return v.map((x) => Math.round((x / s) * 1000) / 1000);
}
/** Éves lépés: a trend a korszak iránya felé mozdul, véletlen hullámokkal; az előző év sikeres művei és koncertjei a saját stílusukat erősítik. */
export function trendYear(m: MWorld): void {
  const r = rngOf(m, 'trend'), y = yearOf(m), era = trendAt(y), hit = new Array(NST).fill(0); for (const w of m.works) if (m.day - w.day < 370 && w.q > 0.72) hit[w.style] += w.q - 0.7;
  const hs = hit.reduce((a, b) => a + b, 0) || 1, v = m.trend.map((x, k) => Math.max(0.004, (x + 0.12 * (era[k] - x)) * (1 + r.n(0, 0.05)) + 0.01 * (hit[k] / hs))), s = v.reduce((a, b) => a + b, 0), old = m.trend; m.trend = v.map((x) => Math.round((x / s) * 1000) / 1000);
  let k = 0, best = 0; for (let j = 0; j < NST; j++) { const d = m.trend[j] - old[j]; if (Math.abs(d) > Math.abs(best)) { best = d; k = j; } }
  if (Math.abs(best) > 0.012) chron(m, 'art', `A hangversenyélet ízlése változik: ${best > 0 ? 'erősödik' : 'gyengül'} az érdeklődés a(z) ${STYLE_HU[STYLES[k]]} iránt.`, { w: 0.35 });
  (m.ser.trend ??= []).push(...m.trend);
}

// ---------------------------------------------------------------- művek
const FORMS = ['Szonáta', 'Vonósnégyes', 'Trió', 'Concertino', 'Három tétel', 'Capriccio', 'Rapszódia', 'Szvit', 'Variációk', 'Fantázia', 'Divertimento', 'Notturno', 'Dalciklus', 'Kantáta', 'Kamaraszimfónia', 'Prelúdiumok', 'Táncszvit', 'Passacaglia', 'Elégia', 'Toccata', 'Öt bagatell', 'Concerto'];
const POETIC = ['Fényjelek', 'Téli zene', 'Árnyékrajz', 'Hajnali ének', 'Körforgás', 'Üvegharangok', 'Lassú folyó', 'Kertek', 'Visszhangok', 'Hét pillanat', 'Vízjelek', 'Csillagtérkép', 'Emlékezet', 'Széljegyzetek', 'Tükrök', 'Homokóra', 'Átjárók', 'Rétegek', 'Madárnyelv', 'Mozdulatlan idő', 'Hídak', 'Felhőjáték', 'Esti litánia', 'Töredékek', 'Párbeszédek', 'Szélrózsa'];
const FOR = ['zongorára', 'hegedűre és zongorára', 'vonósnégyesre', 'fuvolára', 'kamaraegyüttesre', 'vegyeskarra', 'zenekarra', 'orgonára', 'gordonkára', 'klarinétra és vonósokra', 'ütőhangszerekre', 'énekhangra és zongorára', 'fúvósötösre', 'brácsára', 'két zongorára', 'vonószenekarra'];
const BY_STYLE: Record<number, string[]> = { 0: ['Partita', 'Ricercare', 'Fantázia régi dallamokra'], 5: ['Dalciklus', 'Egyfelvonásos opera', 'Jelenet', 'Kantáta'], 6: ['Feldolgozások', 'Balladák', 'Táncok', 'Rapszódia népi dallamokra'], 7: ['Rögtönzések', 'Hangképek', 'Szvit jazz-zenekarra', 'Balladák'] };
function workTitle(m: MWorld, r: Rng, style: number): string {
  const sp = BY_STYLE[style]; let t = sp && r.bool(0.6) ? r.pick(sp) : r.bool(style === 4 ? 0.7 : 0.35) ? r.pick(POETIC) : `${r.pick(FORMS)} ${r.pick(FOR)}`;
  if (m.works.some((w) => w.title === t)) t += ` (${yearOf(m)})`; return t;
}
const composerScore = (p: P): number => 0.42 * p.sk[SK.creat] + 0.26 * p.sk[SK.ai] + 0.2 * p.sk[SK.theory] + 0.12 * p.sk[SK.mus];
/** Új mű születik. A stílus a szerző érdeklődéséből, a minőség az alkotói képességekből adódik. */
export function compose(m: MWorld, p: P, r: Rng): Work {
  const style = r.weighted(STYLES.map((_, k) => k), (k) => p.taste[k] + 0.02) ?? 4, q = Math.round(clamp(composerScore(p) + r.n(0, 0.08), 0.05, 0.99) * 1000) / 1000;
  const w: Work = { id: uid(m, 'w'), day: m.day, by: p.id, title: workTitle(m, r, style), style, q, inst: p.inst };
  m.works.push(w); if (p.s) p.s.works++; if (p.t) p.t.works++; p.sk[SK.creat] = clamp(p.sk[SK.creat] + 0.004, 0, 0.985); p.fame = clamp(p.fame + 0.012 * Math.max(0, q - 0.55) * (0.6 + 2 * m.trend[style]), 0, 1); addStat(m, 'works');
  const i = inst(m, p.inst); if (i) acc(i, 'works'); return w;
}

// ---------------------------------------------------------------- együttesek
const NAMES = ['Aurora', 'Meridián', 'Kairosz', 'Lumen', 'Pannon', 'Echo', 'Arcus', 'Solaris', 'Tempus', 'Szíriusz', 'Borostyán', 'Zefír', 'Orfeusz', 'Ikarosz', 'Délibáb', 'Aranyág', 'Kaláris', 'Novum', 'Kontraszt', 'Akcent', 'Fermáta', 'Rubato', 'Ostinato', 'Cantus', 'Anima', 'Passeggio', 'Boreas', 'Camerata Nova', 'Prisma', 'Vertikál'];
const KINDS: { kind: string; need: Major[][]; suffix: string; lead: Major[] }[] = [
  { kind: 'vonósnégyes', need: [['violin'], ['violin'], ['viola'], ['cello']], suffix: 'Vonósnégyes', lead: ['violin', 'viola', 'cello'] },
  { kind: 'zongoratrió', need: [['piano'], ['violin'], ['cello']], suffix: 'Trió', lead: ['piano', 'violin', 'cello'] },
  { kind: 'fúvósötös', need: [['flute'], ['oboe'], ['clarinet'], ['horn'], ['bassoon']], suffix: 'Fúvósötös', lead: ['flute', 'oboe', 'clarinet', 'horn', 'bassoon'] },
  { kind: 'könnyűzenei együttes', need: [['pop', 'voice'], ['pop', 'guitar', 'piano'], ['pop', 'jazz', 'bass'], ['pop', 'perc']], suffix: 'Band', lead: ['pop'] },
  { kind: 'jazzformáció', need: [['jazz', 'sax', 'trumpet'], ['jazz', 'piano', 'guitar'], ['jazz', 'bass'], ['jazz', 'perc']], suffix: 'Quartet', lead: ['jazz', 'sax'] },
  { kind: 'régizene-együttes', need: [['early', 'harpsichord'], ['early', 'violin', 'flute'], ['early', 'cello', 'voice']], suffix: 'Consort', lead: ['early', 'harpsichord'] },
  { kind: 'énekegyüttes', need: [['voice', 'choir'], ['voice', 'choir'], ['voice', 'choir', 'church'], ['voice', 'choir', 'church']], suffix: 'Énekegyüttes', lead: ['voice', 'choir', 'church'] },
  { kind: 'népzenei együttes', need: [['folk'], ['folk', 'violin', 'cimbalom'], ['folk', 'bass', 'viola']], suffix: 'Banda', lead: ['folk', 'cimbalom'] },
  { kind: 'kortárs zenei műhely', need: [['composition'], ['piano', 'perc', 'flute', 'clarinet'], ['violin', 'cello', 'voice', 'guitar'], ['perc', 'clarinet', 'piano', 'sax']], suffix: 'Műhely', lead: ['composition', 'perc'] },
  { kind: 'duó', need: [['piano', 'guitar', 'harp', 'accordion', 'organ'], ['violin', 'cello', 'flute', 'clarinet', 'voice', 'viola', 'oboe', 'trumpet', 'sax', 'horn']], suffix: 'Duó', lead: ['piano', 'guitar', 'harp', 'accordion'] },
];
const live = (m: MWorld): Ensemble[] => m.ensembles.filter((e) => !e.ended);
const ensQ = (m: MWorld, e: Ensemble): number => { const M = e.members.map((id) => m.people[id]).filter(Boolean); return M.length ? M.reduce((a, p) => a + 0.5 * p.sk[SK.ens] + 0.3 * p.sk[SK.mus] + 0.2 * p.sk[SK.tech], 0) / M.length : 0; };
/** Együttes alapítása: a kezdeményező a szakjának megfelelő formációhoz keres társakat a saját intézményében. */
export function foundEnsemble(m: MWorld, i: Inst, founder: P, r: Rng, busy: Map<string, number>): Ensemble | null {
  const K = KINDS.filter((k) => k.lead.includes(founder.major)); if (!K.length) return null; const k = r.pick(K);
  const pool = [...studentsOf(m, i), ...teachersOf(m, i)].filter((p) => p.id !== founder.id && (busy.get(p.id) ?? 0) < 2 && !p.s?.exch && (p.kind === founder.kind || r.bool(0.15)));
  const mem: P[] = [founder], slots = k.need.slice(); const own = slots.findIndex((s) => s.includes(founder.major)); if (own >= 0) slots.splice(own, 1);
  for (const s of slots) { const c = pool.filter((p) => s.includes(p.major) && !mem.includes(p)); if (!c.length) return null; const p = r.weighted(c, (p) => 0.1 + p.sk[SK.ens] * (p.q ? 0.5 : 0.4 + p.tr[TR.coop]) * (1 + 0.004 * (founder.rel[p.id] ?? 0))); if (!p) return null; mem.push(p); }
  const used = new Set(m.ensembles.map((e) => e.name)), real = mem.some((p) => p.q); let name = '';
  for (let t = 0; t < 12 && (!name || used.has(name)); t++) name = !real && r.bool(0.3) ? `${surname(founder.name, founder.home)} ${k.suffix}` : `${r.pick(NAMES)} ${k.suffix}`;
  if (used.has(name)) name += ` (${yearOf(m)})`;
  const e: Ensemble = { id: uid(m, 'e'), name, kind: k.kind, members: mem.map((p) => p.id), inst: i.id, since: m.day, quality: 0, fame: 0.02, concerts: 0 }; e.quality = Math.round(ensQ(m, e) * 1000) / 1000;
  m.ensembles.push(e); for (const p of mem) { busy.set(p.id, (busy.get(p.id) ?? 0) + 1); note(m, p, `Társaival megalapította: ${name} (${k.kind}).`); for (const q of mem) if (q.id < p.id) shiftRel(p, q, 10); }
  acc(i, 'ensNew'); addStat(m, 'ensembles');
  if (i.id === m.focus) chron(m, 'art', `Új együttes ${i.short} falai között: ${name} (${k.kind}, ${mem.length} tag).`, { inst: i.id, who: [founder.id], w: 0.3 });
  return e;
}
function ensemblesMonth(m: MWorld): void {
  const r = rngOf(m, 'ens');
  for (const e of live(m)) {
    const M = e.members.map((id) => m.people[id]).filter((p) => p && p.kind !== 'gone'); if (M.length < 2 || M.length < e.members.length - 1) { end(m, e, 'tagjai szétszéledtek'); continue; }
    e.members = M.map((p) => p.id); e.quality = Math.round(ensQ(m, e) * 1000) / 1000;
    const n = r.bool(0.25 + 0.5 * e.fame) ? 1 : 0; if (n) { e.concerts++; const I = inst(m, e.inst); for (const p of M) { p.sk[SK.ens] = clamp(p.sk[SK.ens] + 0.004, 0, 0.985); p.sk[SK.net] = clamp(p.sk[SK.net] + 0.003, 0, 0.97); p.fame = clamp(p.fame + 0.004 * Math.max(0, e.quality - 0.5) * (1 + e.fame), 0, 1); if (p.s) p.s.concerts++; if (p.t) p.t.concerts++; } if (I) acc(I, 'ensConcerts'); }
    e.fame = Math.round(clamp(e.fame + (clamp((e.quality - 0.45) * 1.7, 0, 0.95) - e.fame) / 40 + r.n(0, 0.004), 0.005, 0.97) * 1000) / 1000;
    // a tagok elvégzik a képzést: a jó együttes hivatásosként együtt marad, a többi feloszlik
    const out = M.filter((p) => p.kind === 'alum').length; if (out === M.length && e.inst) { if (e.quality > 0.62 && r.bool(0.6)) { e.inst = null; for (const p of M) note(m, p, `${e.name}: hivatásos együttesként folytatják.`); } else { end(m, e, 'a tagok a diploma után külön utakra indultak'); continue; } }
    else if (out > 0 && out < M.length && r.bool(0.04)) { end(m, e, 'a tagok egy része elvégezte a képzést'); continue; }
    if (M.some((a) => M.some((b) => a.id < b.id && (a.rel[b.id] ?? 0) < -45)) && r.bool(0.2)) { end(m, e, 'a tagok összekülönböztek'); continue; }
    if (!e.inst && (m.day - e.since > 365 * 25 || (e.fame < 0.12 && m.day - e.since > 365 * 6 && r.bool(0.05)))) end(m, e, 'visszavonultak a pódiumtól');
  }
  if (m.ensembles.length > 160) { const dead = m.ensembles.filter((e) => e.ended).sort((a, b) => a.fame - b.fame || (a.id < b.id ? -1 : 1)); const cut = new Set(dead.slice(0, m.ensembles.length - 160).map((e) => e.id)); m.ensembles = m.ensembles.filter((e) => !cut.has(e.id)); }
}
function end(m: MWorld, e: Ensemble, why: string): void { e.ended = m.day || 1; if (e.fame > 0.4) chron(m, 'art', `Feloszlott ${e.name} (${e.kind}): ${why}.`, { inst: e.inst ?? undefined, w: 0.35 }); }

// ---------------------------------------------------------------- havi lépés
const PERF = new Set<string>(['musicology', 'pedagogy', 'composition', 'film']);
/** A tanítási hónapok művészeti élete minden intézményben. */
export function artsMonth(m: MWorld): void {
  const busy = new Map<string, number>(); for (const e of live(m)) for (const id of e.members) busy.set(id, (busy.get(id) ?? 0) + 1);
  for (const i of liveInsts(m)) {
    const r = rngOf(m, 'art:' + i.id), cp = concertPlan(m, i), S = studentsOf(m, i), T = teachersOf(m, i), focus = i.id === m.focus;
    acc(i, 'concerts', cp.n / 10); acc(i, 'aud', (cp.n / 10) * cp.att);
    // hallgatói fellépések: a koncertélet szintjével arányosan
    const nS = Math.round(S.length * 0.05 * cp.level + r.f()); for (let k = 0; k < nS; k++) { const s = r.weighted(S, (s) => (PERF.has(s.major) || s.s!.exch ? 0 : 0.05 + examScore(s) * (0.6 + s.tr[TR.amb]))); if (!s) break; const q = examScore(s) + r.n(0, 0.04); s.s!.concerts++; s.sk[SK.net] = clamp(s.sk[SK.net] + 0.004, 0, 0.97); s.fame = clamp(s.fame + 0.006 * Math.max(0, q - 0.55), 0, 1); s.sat = clamp(s.sat + 0.01, 0, 0.97); if (focus && q > 0.84 && r.bool(0.2)) chron(m, 'art', `${s.name} (${MAJOR_HU[s.major]}) hangversenye nagy visszhangot keltett ${i.short} közönsége előtt.`, { inst: i.id, who: [s.id], w: 0.3 }); }
    // oktatók koncertjei: az ismertség a pódiumon épül, és lassan kopik
    for (const t of T) { if (PERF.has(t.major)) continue; if (r.bool(0.08 + 0.25 * t.fame)) { t.t!.concerts++; t.fame = clamp(t.fame + 0.005 * Math.max(0, 0.5 * t.sk[SK.mus] + 0.5 * t.sk[SK.tech] - 0.6) * (1.2 - t.fame), 0, 1); } }
    // új művek: zeneszerzők és alkotó hajlamú előadók
    for (const p of [...T, ...S]) { const cmp = p.major === 'composition'; if (!cmp && p.sk[SK.creat] < 0.66) continue; if (!r.bool(cmp ? 0.07 : 0.008 + 0.03 * (i.pol.cur[6] + i.pol.cur[5]))) continue; const w = compose(m, p, r); if (r.bool(0.5 + 0.4 * cp.level - 0.3)) { w.prem = true; acc(i, 'prem'); if (w.q > 0.8 && (focus || w.q > 0.9)) chron(m, 'art', `Ősbemutató ${i.short} hangversenytermében: ${p.name} – ${w.title}.`, { inst: i.id, who: [p.id], w: focus ? 0.42 : 0.3 }); } }
    // együttesalapítás: a kamarazene súlya a tantervben és a hallgatók együttműködési készsége szerint
    const nE = live(m).filter((e) => e.inst === i.id).length; if (nE < 3 + S.length / 22 && r.bool(clamp(0.06 + 1.2 * i.pol.cur[1] + 0.2 * (i.pos[4] - 0.4), 0.02, 0.6))) { const f = r.weighted([...S, ...T.filter((t) => !t.q)], (p) => ((busy.get(p.id) ?? 0) || p.s?.exch ? 0 : Math.max(0, p.sk[SK.ens] - 0.42) * (p.q ? 0.3 : 0.3 + p.tr[TR.coop]))); if (f) foundEnsemble(m, i, f, r, busy); }
    // műfajközi est: a műsorpolitika engedi, a kezdeményező és a társ szakmai profilja viszi
    if ((i.pol.rep?.cross ?? 0) > 0 && r.bool(0.05 * i.pol.rep.cross)) crossProject(m, i, r, T, cp.att);
    // mesterkurzusok: a vendég egy másik intézmény ismert oktatója
    if (i.pol.mc > 0 && r.bool(Math.min(0.95, i.pol.mc / 10))) masterclass(m, i, r);
  }
  ensemblesMonth(m);
  if (m.works.length > 520) { const keep = new Set([...m.works].sort((a, b) => b.q - a.q || (a.id < b.id ? -1 : 1)).slice(0, 260).map((w) => w.id)); m.works = m.works.filter((w) => keep.has(w.id) || m.day - w.day < 365 * 2); }
}
/**
 * Műfajközi est: két, különböző tanszéken tanító oktató közös produkciója. A kezdeményező az, akinek a műfajközi munkáról ismert, támogató álláspontja van;
 * a társat a szakmai közelség is vonzza. Akinek a kérdésben nincs ismert álláspontja, azt a program nem lépteti fel ilyen esten. Szimulált esemény.
 */
function crossProject(m: MWorld, i: Inst, r: Rng, T: P[], att: number): void {
  const view = (t: P): number | null => (PERF.has(t.major) ? null : viewOf(t, 'cross'));
  const a = r.weighted(T, (t) => { const x = view(t); return x == null ? 0 : Math.max(0, x - 0.45) ** 2 * (0.3 + t.fame); }); if (!a) return;
  const b = r.weighted(T.filter((t) => t.id !== a.id && t.dept !== a.dept), (t) => { const x = view(t); return x == null ? 0 : Math.max(0, x - 0.4) * (0.2 + (affinity(apOf(a), apOf(t)) ?? 0.5)); }); if (!b) return;
  for (const p of [a, b]) { p.t!.concerts++; p.sk[SK.net] = clamp(p.sk[SK.net] + 0.004, 0, 0.97); p.fame = clamp(p.fame + 0.003 * (1.1 - p.fame), 0, 1); note(m, p, `Műfajközi est: közös produkció ${(p === a ? b : a).name} társaságában.`); }
  if (!(a.q && b.q)) shiftRel(a, b, 6);
  acc(i, 'crossP'); acc(i, 'aud', att * 1.15); addStat(m, 'cross');
  if (i.id === m.focus && r.bool(0.6)) chron(m, 'art', `Műfajközi est ${i.short} hangversenytermében: ${a.name} (${MAJOR_HU[a.major]}) és ${b.name} (${MAJOR_HU[b.major]}) közös produkciója.`, { inst: i.id, who: [a.id, b.id], w: 0.3 });
}
/** Az intézmény műsorszerkezete: a műsorpolitika szerinti filmzenei és populáris arány, a maradék az oktatók (ismertséggel súlyozott) repertoárja szerint. */
export function progOf(m: MWorld, i: Inst): { name: string; share: number; pol?: boolean }[] {
  const T = teachersOf(m, i).filter((t) => !PERF.has(t.major)), R = i.pol.rep ?? { pop: 0, film: 0, cross: 0 }, mean = new Array(NST).fill(0); let w = 0;
  for (const t of T) { const k = 0.2 + t.fame; for (let j = 0; j < NST; j++) mean[j] += k * (t.taste[j] ?? 0); w += k; }
  const rest = 1 - R.pop - R.film, s = mean.reduce((x, y) => x + y, 0) || 1;
  return [...STYLES.map((st, j) => ({ name: STYLE_HU[st], share: w ? (rest * mean[j]) / s : 0 })), { name: 'filmzene', share: R.film, pol: true }, { name: 'populáris zene (pop, rock, elektronikus)', share: R.pop, pol: true }];
}
function masterclass(m: MWorld, i: Inst, r: Rng): void {
  const others = liveInsts(m).filter((o) => o.id !== i.id && relation(m, i.iso, o.iso) > -25); if (!others.length) return;
  const o = r.weighted(others, (o) => (i.partners.some((p) => p.with === o.id) ? 4 : 1) * (0.2 + o.prestige)); if (!o) return; const g = r.weighted(teachersOf(m, o), (t) => t.fame * t.fame + 0.002); if (!g) return;
  acc(i, 'mcs'); addStat(m, 'masterclasses'); g.sk[SK.net] = clamp(g.sk[SK.net] + 0.004, 0, 0.97); g.fame = clamp(g.fame + 0.001, 0, 1);
  const S = studentsOf(m, i).filter((s) => s.major === g.major || r.bool(0.05)).slice(0, 14); for (const s of S) { drift(s, g.taste, 0.05); s.sk[SK.ai] = clamp(s.sk[SK.ai] + 0.003, 0, 0.985); s.sk[SK.net] = clamp(s.sk[SK.net] + 0.004, 0, 0.97); s.sat = clamp(s.sat + 0.012, 0, 0.97); }
  const p = i.partners.find((p) => p.with === o.id); if (p) p.v = Math.min(1, p.v + 0.02);
  if (i.id === m.focus && g.fame > 0.45 && r.bool(0.35)) chron(m, 'art', `Mesterkurzus ${i.short} hallgatóinak: a vendég ${g.name} (${o.short}, ${MAJOR_HU[g.major]}).`, { inst: i.id, who: [g.id], w: 0.3 });
}

// ---------------------------------------------------------------- versenyek
const COMPS: { name: string; majors: Major[] }[] = [
  { name: 'zongoraverseny', majors: ['piano'] }, { name: 'hegedűverseny', majors: ['violin'] }, { name: 'gordonka- és brácsaverseny', majors: ['cello', 'viola'] },
  { name: 'énekverseny', majors: ['voice'] }, { name: 'fúvósverseny', majors: ['flute', 'oboe', 'clarinet', 'bassoon', 'horn', 'trumpet', 'trombone'] }, { name: 'orgona- és csembalóverseny', majors: ['organ', 'harpsichord'] }, { name: 'karmesterverseny', majors: ['conducting', 'choir'] }, { name: 'zeneszerzőverseny', majors: ['composition'] },
];
/** Az évi nemzetközi versenyek (október): minden intézmény a legjobbjait küldi; a versenyközpontú intézmények többet. Kitalált versenyek. */
export function competitions(m: MWorld): void {
  const r = rngOf(m, 'comp'), y = yearOf(m), L = liveInsts(m);
  for (const c of COMPS) {
    if (c.name === 'zeneszerzőverseny' && y % 2) continue; if (c.name === 'karmesterverseny' && y % 3) continue; if (c.name === 'orgona- és csembalóverseny' && y % 2 === 0) continue;
    const E: { p: P; i: Inst; sc: number }[] = [];
    for (const i of L) {
      const cand = studentsOf(m, i).filter((s) => c.majors.includes(s.major) && !s.s!.exch).sort((a, b) => examScore(b) - examScore(a) || (a.id < b.id ? -1 : 1)), n = Math.min(cand.length, Math.max(1, Math.round((0.2 + 0.45 * (1 - i.pos[4])) * Math.sqrt(cand.length * i.ws))));
      // a csökkentett részletességű intézmény mintája kisebb, mint a valódi évfolyam: a legjobbja ezért várhatóan gyengébb, mint a valódi legjobb.
      // Ezt a mintavételi torzítást a szélsőérték-statisztika szokásos becslésével egyenlítjük ki, hogy a kiemelt intézmény ne kapjon előnyt.
      const fair = cand.length > 1 && i.ws > 1 ? 0.05 * (Math.sqrt(2 * dlog(cand.length * i.ws)) - Math.sqrt(2 * dlog(cand.length))) : 0;
      for (const p of cand.slice(0, n)) { const base = (c.name === 'zeneszerzőverseny' ? composerScore(p) : examScore(p)) + fair; E.push({ p, i, sc: base + 0.04 * (p.tr[TR.resil] - 0.5) - 0.1 * Math.max(0, p.s!.stress - 0.6) + 0.02 * p.sk[SK.ai] + r.n(0, 0.04) }); p.s!.stress = Math.min(0.95, p.s!.stress + 0.04); }
    }
    if (E.length < 3) continue; E.sort((a, b) => b.sc - a.sc);
    E.slice(0, 3).forEach((e, k) => { const pts = 3 - k; e.p.s!.comps += pts; e.p.fame = clamp(e.p.fame + [0.08, 0.045, 0.025][k], 0, 1); e.p.sk[SK.net] = clamp(e.p.sk[SK.net] + 0.02 * pts, 0, 0.97); acc(e.i, 'compPts', pts); note(m, e.p, `${k + 1}. díj az évi nemzetközi ${c.name}en (szimulált esemény).`); const t = m.people[e.p.s!.teacher ?? '']; if (t) t.fame = clamp(t.fame + 0.006 * pts, 0, 1); });
    const w = E[0]; addStat(m, 'competitions');
    chron(m, 'art', `Az évi nemzetközi ${c.name} győztese ${w.p.name} (${w.i.short})${E[1] ? `; második ${E[1].p.name} (${E[1].i.short})` : ''}.`, { inst: w.i.id, who: [w.p.id], w: w.i.id === m.focus || E[1]?.i.id === m.focus ? 0.5 : 0.3 });
  }
}
