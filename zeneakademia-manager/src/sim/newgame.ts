/**
 * Új világ felépítése egy kezdőévre. A dokumentált adatok (intézmények, vezetők, oktatók, egykori hallgatók) az adatbázisból jönnek;
 * a hiányzó szereplők generáltak, a létszámok, a pedagógiai kultúra és a pénzügyek kiinduló értékei pedig modellfeltevések.
 * A kezdőnap után minden esemény a szimuláció terméke.
 */
import { ensureProfiles } from './prof.ts';
import { dayOf, fmtDate, hashString } from '../engine/index.ts';
import { DATA_VERSION, leaderIn, realInstById } from '../data/db.ts';
import { RESEARCH_VERSION, factYear, partnersIn } from '../data/research.ts';
import { PD, type Major } from './dims.ts';
import { chron, fit, rngOf, teachersOf, ymdOf } from './core.ts';
import { ECON, initCtx, initRelations, relation } from './context.ts';
import { initMethods, mpos } from './methods.ts';
import { PRIOR, makeInst, modelOf, populate, realInstsAt } from './inst.ts';
import { assignTeachers, developMonth } from './edu.ts';
import { calibrate } from './finance.ts';
import { formSenate } from './gov.ts';
import { chooseMethods, updateSchools } from './staff.ts';
import { updateProfile } from './profile.ts';
import { trendAt } from './arts.ts';
import { feedbackYear } from './intl.ts';
import { recordYear } from './series.ts';
import { makePlayer, type Role } from './player.ts';
import type { MWorld, Method } from './types.ts';

export interface NewGame { seed?: string; year?: number; focus?: string; role?: Role; name?: string; sex?: 0 | 1; major?: Major; events?: number; /** homokozó: a szabályokat megkerülő beavatkozások engedélyezettek (lásd sandbox.ts) */ sandbox?: boolean }
/** Választható kezdőévek. A rövid megjegyzés tájékoztató; a kezdőállapot részletei (létszám, kultúra, pénzügyek) modellfeltevések. */
export const START_YEARS: { y: number; note: string }[] = [
  { y: 1875, note: 'az Országos Magyar Királyi Zeneakadémia alapításának éve' }, { y: 1907, note: 'a Liszt Ferenc téri épület megnyitásának éve' }, { y: 1925, note: 'az intézmény ötvenedik éve' },
  { y: 1945, note: 'a háború utáni újrakezdés' }, { y: 1965, note: 'a hatvanas évek közepe' }, { y: 1990, note: 'a rendszerváltás éve' }, { y: 2013, note: 'a felújított főépület megnyitásának éve' }, { y: 2026, note: 'jelen' },
];
export const FORMAT = 1;
export function newWorld(o: NewGame = {}): MWorld {
  const y = Math.round(o.year ?? 2026), seed = o.seed ?? 'zm-' + y, L = realInstsAt(y), want = o.focus ?? 'lfze', focus = L.some((x) => x.id === want) ? want : L.some((x) => x.id === 'lfze') ? 'lfze' : L[0]?.id;
  if (!focus) throw new Error(`A(z) ${y}. évben még egyetlen intézmény sem működik az adatbázisban.`);
  const F = realInstById(focus)!, day = F.founded === y ? dayOf(y, 11, 15) : dayOf(y, 9, 1); // 1970 előtt a napsorszám negatív: itt nem szabad nullával összevetni
  const m: MWorld = { format: FORMAT, dataVersion: `${DATA_VERSION}+${RESEARCH_VERSION}`, seed, id: 'z' + hashString(seed + '|' + y + '|' + focus + (o.sandbox ? '|homokozo' : '')).toString(36), parent: null, mode: 'observer', day, start: day, rng: {}, focus, insts: {}, people: {}, ctx: {}, rel: {},
    trend: trendAt(y), methods: initMethods(), ensembles: [], works: [], chron: [], threads: [], feedback: {}, ser: {}, rank: [], stats: {}, player: null, commands: [], settings: { events: o.events ?? 1, pause: true }, seq: 1 };
  for (const iso of Object.keys(ECON)) m.ctx[iso] = initCtx(m, iso, y); initRelations(m);
  const lead: string[] = [], reserved = new Map<string, string>();
  // az intézmények dokumentált vezetői a saját intézményükhöz tartoznak: más intézmény névsora nem viheti el őket (két intézmény közös vezetőjét a sorrendben első kapja)
  for (const R of [...L].sort((a, b) => (a.id === focus ? -1 : b.id === focus ? 1 : 0))) { const x = leaderIn(R, y, F.founded === y ? '11-15' : '09-01'); if (x && !reserved.has(x.p.q)) reserved.set(x.p.q, R.id); }
  for (const R of [...L].sort((a, b) => (a.id === focus ? -1 : b.id === focus ? 1 : 0))) {
    const X = modelOf(R.id)!, i = makeInst(m, R, X, y, R.id === focus); m.insts[i.id] = i; const res = populate(m, i, R, y, R.id === focus, reserved);
    // A kezdőnapon a régebb óta ismert, az intézmény profiljához közel álló módszereket az intézmény már támogatja (legfeljebb négyet),
    // és az oktatók ennek megfelelően választottak: a világ nem egy átmenet közepén indul.
    const near = (x: Method): number => 1 - 2.2 * Math.sqrt(mpos(x).slice(0, 5).reduce((s, c, k) => s + (c - i.pos[k]) * (c - i.pos[k]), 0) / 5);
    for (const x of Object.values(m.methods).filter((x) => x.id !== 'master' && x.since <= y - 8).sort((a, b) => near(b) - near(a)).slice(0, 4)) { const n = near(x), lv = n > 0.6 && y - x.since >= 25 ? 2 : n > 0.45 ? 1 : 0; if (lv) i.pol.methods[x.id] = lv; }
    assignTeachers(m, i); for (let k = 0; k < 8; k++) chooseMethods(m, i); for (const t of teachersOf(m, i)) if ((t.t!.mexp ?? 0) < 12) t.t!.mexp = 48;
    // a felsőbb évesek az addigi tanulmányi éveik hozadékával indulnak: ugyanaz a képzési modell fut le rajtuk, mint később a szimulációban
    for (let k = 1; k <= 70; k++) developMonth(m, i, (s) => !s.q && (s.s!.year - 1) * 10 + PRIOR[s.s!.prog] >= k, true);
    formSenate(m, i, true); updateSchools(m, i); updateProfile(m, i); calibrate(m, i);
    const since = ymdOf(i.rectorSince).y; let ny = since + i.pol.term; while (dayOf(ny, 5, 15) <= day + 45) ny += i.pol.term; i.nextRector = dayOf(ny, 5, 15);
    if (R.id === focus && res.leader) lead.push(res.leader.n);
  }
  // kiinduló partnerségek: jó viszonyú országok hasonló rangú, hasonló felfogású intézményei között
  const all = Object.values(m.insts), r = rngOf(m, 'init');
  // a kezdőévre dokumentált kétoldalú együttműködések (kutatási réteg) partnerségként indulnak; a többi kiinduló partnerség modellfeltevés
  for (const i of all) for (const f of partnersIn(i.id, y)) { const o = m.insts[f.inst!]; if (!o || o.id === i.id) continue; const kind = f.kind === 'joint-program' ? 'joint' as const : 'exchange' as const, since = Math.min(y, factYear(f.from) ?? y);
    for (const [u, v] of [[i, o], [o, i]] as const) if (!u.partners.some((p) => p.with === v.id && p.kind === kind)) u.partners.push({ with: v.id, kind, since, v: 0.5 }); }
  if (y >= 1920) for (const i of all) { const n = Math.round(1 + 3 * i.pos[PD.intl]); for (let k = i.partners.length; k < n; k++) { const C = all.filter((x) => x.id !== i.id && !i.partners.some((p) => p.with === x.id) && relation(m, i.iso, x.iso) > 0); const x = r.weighted(C, (x) => Math.max(0.01, 0.5 * (1 - Math.abs(x.prestige - i.prestige) * 2) + 0.3 * fit(i.pos, x.pos) + 0.003 * relation(m, i.iso, x.iso))); if (!x) break; i.partners.push({ with: x.id, kind: 'exchange', since: y, v: 0.35 }); if (!x.partners.some((p) => p.with === i.id)) x.partners.push({ with: i.id, kind: 'exchange', since: y, v: 0.35 }); } }
  m.rank = all.map((i): [string, number] => [i.id, i.prestige]).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  const f = m.insts[focus];
  chron(m, 'found', `A szimuláció kezdete: ${fmtDate(day)} Kiemelt intézmény: ${f.name} (${f.city}). ${lead.length ? `A dokumentált vezető a kezdőévben: ${lead[0]}. ` : ''}Innen minden esemény a szimuláció terméke, nem dokumentált történet.`, { inst: focus, w: 1 });
  if (o.sandbox) { m.sandbox = true; chron(m, 'sandbox', 'Ez a világ homokozó: a szabályokat megkerülő beavatkozások is lehetségesek, és mindegyik „Homokozó:” jelzéssel kerül a krónikába. A kapott eredmény szimuláció: nem valós adat és nem előrejelzés.', { inst: focus, w: 0.9 }); }
  if (o.role && o.role !== 'observer') { makePlayer(m, f, o.role, o); assignTeachers(m, f); }
  ensureProfiles(m); feedbackYear(m); recordYear(m);
  return m;
}
