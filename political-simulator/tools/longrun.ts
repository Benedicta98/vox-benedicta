/**
 * Hosszú távú próbajáték (10, 25, 50 év): fejlődik-e változatosan és következetesen a politikai világ, stabilak-e a gazdasági mutatók,
 * és nem kerül-e a rendszer ismétlődő vagy értelmetlen állapotba.
 *   node tools/longrun.ts [ország] [évek] [magok száma] [forgatókönyv]
 * A teszt (tests/longrun.test.ts) ugyanezt a mérést használja. Hibakóddal áll le, ha egy játék megsért egy szabályt.
 */
import { newGame, type NewGame } from '../src/game/newgame.ts';
import { tick } from '../src/game/tick.ts';
import { iso } from '../src/core/calendar.ts';
import type { World } from '../src/world/types.ts';

/** mutató → [név, elfogadott minimum, elfogadott maximum], százalékban */
export const LIMITS: Record<string, [string, number, number]> = {
  growth: ['növekedés', -25, 25], infl: ['infláció', -8, 250], unemp: ['munkanélküliség', 0, 45], debt: ['adósság', -20, 400], deficit: ['hiány', -20, 60], sat: ['elégedettség', 5, 95],
};
export interface LongRun {
  country: string; years: number; seed: string; secs: number; saveMb: number;
  /** a fő mutatók szélső értékei, százalékban */ range: Record<string, [number, number]>;
  /** megsértett szabályok; üres, ha a játék rendben lefutott */ faults: string[];
  /** parlamenti választások: nap, győztes, a győztes mandátum- és szavazataránya, a pártok tényleges száma szavazat és mandátum szerint */
  elections: { day: number; win: string; name: string; seats: number; votes: number; enpv: number; enpp: number; snap: boolean }[];
  /** hányszor nyert más párt, mint az előző választáson */ flips: number; /** a leghosszabb sorozat, amelyben ugyanaz a párt nyert */ streak: number;
  /** hányszor került más párt a kormány élére */ leadChanges: number; govs: number;
  /** a kezdőnapon létező pártok mandátumaránya a játék végén */ oldShare: number; /** a kezdőnap után alakult párt adott-e kormányfőt */ newLed: boolean;
  /** krónikabejegyzések száma fajtánként */ chron: Record<string, number>;
  /** a különböző hírcímek aránya (a számokat nem számítva) */ titles: number; /** a leggyakoribb hírcímminta előfordulása ezer hírre */ topTitle: number;
  /** a leghosszabb idő napokban működő (nem ügyvezető) kormány nélkül */ noGov: number; /** egy naptári évben tartott legtöbb parlamenti választás */ maxPerYear: number;
  activeParties: number; allParties: number;
}

/** A világ szerkezeti ellenőrzése: minden hivatkozás élő szereplőre és pártra mutat, a mandátumok száma állandó. */
export function audit(w: World, size: number): string[] {
  const n = w.nation, out: string[] = [], act = new Set(n.parties.filter((p) => p.active).map((p) => p.id));
  if (n.mps.length !== size) out.push(`a képviselők száma ${n.mps.length}, nem ${size}`);
  for (const m of n.mps) { if (m.vacant ? m.party !== '' : !act.has(m.party)) { out.push(`képviselő megszűnt vagy ismeretlen pártban: ${m.name} (${m.party})`); break; } }
  for (const p of n.parties) if (p.active && !(p.id === 'EGYEB' || p.id === 'NEMZ') && !n.actors[p.leader]) { out.push(`a ${p.short} elnöke nem létező szereplő`); break; }
  const g = n.government;
  if (g) { for (const p of g.parties) if (!act.has(p)) out.push(`megszűnt párt a kormányban: ${p}`); if (!g.caretaker && !n.actors[g.pm]) out.push('a kormányfő nem létező szereplő'); if (new Set(g.ministers.map((m) => m.post)).size !== g.ministers.length) out.push('egy tárcának két minisztere van'); }
  for (const [p, s] of Object.entries(n.support)) if (!Number.isFinite(s) || s < 0 || s > 1) out.push(`a ${p} támogatottsága értelmetlen: ${s}`);
  const tot = Object.entries(n.support).filter(([p]) => act.has(p)).reduce((a, [, s]) => a + s, 0); if (act.size && (tot < 0.5 || tot > 1.02)) out.push(`a támogatottságok összege ${tot.toFixed(3)}`);
  for (const v of n.vacant ?? []) if (!n.mps.some((m) => m.vacant && m.cid === v.cid)) out.push(`időközi választás kitűzve betöltött helyre: ${v.cid}`);
  return out;
}

export function longRun(country: string, years: number, seed: string, scenario?: string): LongRun {
  const w = newGame({ seed, mode: 'observer', country, ...(scenario ? { scenario } : {}) } as NewGame), n = w.nation, e = w.countries[country].eco, t0 = performance.now();
  const start = new Set(n.parties.filter((p) => p.active).map((p) => p.id)), range: Record<string, [number, number]> = {}, faults: string[] = [], elections: LongRun['elections'] = [], perYear: Record<number, number> = {};
  const track = (k: string, v: number): void => { const x = (range[k] ??= [v, v]); x[0] = Math.min(x[0], v); x[1] = Math.max(x[1], v); if (!Number.isFinite(v)) faults.push(`${k} nem véges szám (${iso(w.day)})`); };
  // a parlament létszáma a hatályos szabályt követi: ha egy dokumentált reform megváltoztatja (Magyarország, 2011: 386 → 199), az nem hiba
  let size = n.mps.length, rule = w.countries[country].inst.lower.seats;
  let el = n.elections.length, lead = n.government?.parties[0] ?? '', leadChanges = 0, newLed = false, gap = 0, noGov = 0, snaps = (n.chron ?? []).filter((c) => c.kind === 'snap').length;
  for (let d = 0; d < 365.25 * years && faults.length < 6; d++) {
    tick(w); { const now = w.countries[country].inst.lower.seats; if (now !== rule) { rule = now; size = now; } }
    const g = n.government; if (!g || g.caretaker) { gap++; noGov = Math.max(noGov, gap); } else { gap = 0; if (g.parties[0] !== lead) { leadChanges++; lead = g.parties[0]; } if (!start.has(g.parties[0])) newLed = true; }
    for (; el < n.elections.length; el++) {
      const x = n.elections[el]; if (x.kind !== 'parliament') continue;
      const S = Object.values(x.seats).reduce((a, b) => a + b, 0), top = Object.entries(x.seats).sort((a, b) => b[1] - a[1])[0], y = new Date(x.day * 864e5).getUTCFullYear(), sn = (n.chron ?? []).filter((c) => c.kind === 'snap').length;
      if (S !== size) faults.push(`${iso(x.day)}: a kiosztott mandátumok száma ${S}, nem ${size}`);
      perYear[y] = (perYear[y] ?? 0) + 1;
      elections.push({ day: x.day, win: top[0], name: x.names[top[0]]?.[0] ?? top[0], seats: top[1] / S, votes: x.list[top[0]] ?? 0, enpv: 1 / Object.values(x.list).reduce((a, b) => a + b * b, 0), enpp: 1 / Object.values(x.seats).reduce((a, b) => a + (b / S) ** 2, 0), snap: sn > snaps }); snaps = sn;
    }
    if (d % 30 === 0) { for (const k of ['growth', 'infl', 'unemp', 'debt', 'deficit'] as const) track(k, e[k] * 100); track('sat', n.satisfaction); for (const f of audit(w, size)) faults.push(`${iso(w.day)}: ${f}`); }
  }
  for (const [k, [a, b]] of Object.entries(range)) if (a < LIMITS[k][1] || b > LIMITS[k][2]) faults.push(`${LIMITS[k][0]} a tartományon kívül: ${a.toFixed(1)}…${b.toFixed(1)}`);
  let flips = 0, streak = elections.length ? 1 : 0, run = 1; for (let i = 1; i < elections.length; i++) { if (elections[i].win !== elections[i - 1].win) { flips++; run = 1; } else run++; streak = Math.max(streak, run); }
  const chron: Record<string, number> = {}; for (const c of n.chron ?? []) chron[c.kind] = (chron[c.kind] ?? 0) + 1;
  const pat = n.news.map((x) => x.title.replace(/\d+([,.]\d+)?/g, '#')), cnt = new Map<string, number>(); for (const t of pat) cnt.set(t, (cnt.get(t) ?? 0) + 1);
  return {
    country, years, seed, secs: (performance.now() - t0) / 1000, saveMb: JSON.stringify(w).length / 1048576, range, faults, elections, flips, streak, leadChanges, govs: n.government?.no ?? 0,
    oldShare: n.mps.filter((m) => start.has(m.party)).length / Math.max(1, n.mps.length), newLed, chron, titles: new Set(n.news.map((x) => x.title)).size / Math.max(1, n.news.length), topTitle: (1000 * Math.max(0, ...cnt.values())) / Math.max(1, pat.length),
    noGov, maxPerYear: Math.max(0, ...Object.values(perYear)), activeParties: n.parties.filter((p) => p.active).length, allParties: n.parties.length,
  };
}

const HU: Record<string, string> = { split: 'szakadás', founded: 'új párt', merged: 'egyesülés', dissolved: 'megszűnés', defect: 'frakcióváltás', leader: 'elnökváltás', reshuffle: 'kormányátalakítás', minister: 'minisztercsere', govfall: 'kormánybukás', confidence: 'bizalmi szavazás', snap: 'előrehozott választás', byelection: 'időközi választás', coalition: 'koalícióváltozás', generation: 'fiatalítás', pm: 'kormányfőváltás', gov: 'új kormány', head: 'új államfő', election: 'választás' };
export function describe(r: LongRun): string {
  const med = (x: number[]): string => (x.length ? [...x].sort((a, b) => a - b)[x.length >> 1].toFixed(1) : '–');
  return [
    `${r.country}, ${r.years} év, mag ${r.seed}: ${r.secs.toFixed(1)} s, mentés ${r.saveMb.toFixed(1)} MB${r.faults.length ? ` — HIBA: ${r.faults.join('; ')}` : ''}`,
    '  ' + Object.entries(r.range).map(([k, v]) => `${LIMITS[k][0]} ${v[0].toFixed(1)}…${v[1].toFixed(1)}`).join(' | '),
    `  választások: ${r.elections.map((x) => `${new Date(x.day * 864e5).getUTCFullYear()}${x.snap ? '*' : ''} ${x.name.slice(0, 14)} ${Math.round(x.seats * 100)}%`).join(' · ')}`,
    `  győztesváltás ${r.flips}/${Math.max(0, r.elections.length - 1)}, leghosszabb győzelmi sor ${r.streak}, váltás a kormány élén ${r.leadChanges}, kormányok ${r.govs}, pártok tényleges száma (szavazat) ${med(r.elections.map((x) => x.enpv))}, (mandátum) ${med(r.elections.map((x) => x.enpp))}`,
    `  a kezdő pártok mandátumaránya a végén ${Math.round(r.oldShare * 100)}%, új párt adott kormányfőt: ${r.newLed ? 'igen' : 'nem'}, pártok ${r.activeParties} aktív / ${r.allParties} összes`,
    `  krónika: ${Object.entries(r.chron).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${HU[k] ?? k} ${v}`).join(', ')}`,
    `  eltérő hírcím ${Math.round(r.titles * 100)}%, a leggyakoribb címminta ${r.topTitle.toFixed(1)}/1000 hír, leghosszabb idő működő kormány nélkül ${r.noGov} nap, legtöbb választás egy évben ${r.maxPerYear}`,
  ].join('\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [country = 'HUN', years = '25', seeds = '3', scenario] = process.argv.slice(2); let bad = 0;
  for (let s = 1; s <= +seeds; s++) { const r = longRun(country, +years, `hosszu${s}`, scenario); console.log(describe(r)); bad += r.faults.length; }
  process.exitCode = bad ? 1 : 0;
}
