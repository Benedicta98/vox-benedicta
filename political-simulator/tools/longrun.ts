/**
 * Hosszú távú próbajáték (10, 25, 50 év): fejlődik-e változatosan és következetesen a politikai világ, stabilak-e a gazdasági mutatók,
 * és nem kerül-e a rendszer ismétlődő vagy értelmetlen állapotba.
 *   node tools/longrun.ts [ország] [évek] [magok száma] [forgatókönyv]
 * A teszt (tests/longrun.test.ts) ugyanezt a mérést használja. Hibakóddal áll le, ha egy játék megsért egy szabályt.
 */
import { isResidual } from '../src/world/residual.ts';
import { newGame, type NewGame } from '../src/game/newgame.ts';
import { tick } from '../src/game/tick.ts';
import { iso } from '../src/core/calendar.ts';
import type { World } from '../src/world/types.ts';
import { GEO_MIN, geoSize, geoSpread } from '../src/society/model.ts';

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
  /** a kezdőnapon létező pártok mandátumaránya a játék végén */ oldShare: number; /** a kezdőnapon létező pártok listás szavazataránya az utolsó parlamenti választáson */ oldVotes: number; /** a kezdőnap után alakult párt adott-e kormányfőt */ newLed: boolean;
  /** krónikabejegyzések száma fajtánként */ chron: Record<string, number>;
  /** a különböző hírcímek aránya (a számokat nem számítva) */ titles: number; /** a leggyakoribb hírcímminta előfordulása ezer hírre */ topTitle: number;
  /** a leghosszabb idő napokban működő (nem ügyvezető) kormány nélkül */ noGov: number; /** egy naptári évben tartott legtöbb parlamenti választás */ maxPerYear: number;
  activeParties: number; allParties: number;
  /** a körzetek közti különbség a játék végén: a legalább 5%-os pártok körzeti logit-szórása a célértékhez (az ország kezdőnapi szintje × a dokumentált méretfüggés) mérve,
   *  szavazataránnyal súlyozva. 1 körül a területi különbségek megmaradtak; 0,5 alatt a körzetek egyformává váltak (ekkor a relatív többség minden egyéni körzetet elvisz). */
  geo: number;
  /** nemzetközi kapcsolatok: a krónika fajtánként, az Unió, szankciók, viták, válságok, vándorlás, kereskedelem */
  intl?: { log: Record<string, number>; eu: number; joined: string[]; votes: number; vetoes: number; sanc: number; sancNew: number; disputes: number; hard: number; tradewars: number; debt: number; recMonths: number; enMonths: number; trade: [number, number]; pair: [number, number]; migrIn: number; migrOut: number; movedM: number; newsShare: number; kb: number; summits: number; pacts: number };
}

/** A világ szerkezeti ellenőrzése: minden hivatkozás élő szereplőre és pártra mutat, a mandátumok száma állandó. */
export function audit(w: World, size: number): string[] {
  const n = w.nation, out: string[] = [], act = new Set(n.parties.filter((p) => p.active).map((p) => p.id));
  if (n.mps.length !== size) out.push(`a képviselők száma ${n.mps.length}, nem ${size}`);
  for (const m of n.mps) { if (m.vacant ? m.party !== '' : !act.has(m.party)) { out.push(`képviselő megszűnt vagy ismeretlen pártban: ${m.name} (${m.party})`); break; } }
  for (const p of n.parties) if (p.active && !isResidual(p) && !n.actors[p.leader]) { out.push(`a ${p.short} elnöke nem létező szereplő`); break; }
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
  const euStart = new Set(Object.values(w.countries).filter((c) => c.orgs.includes('EU')).map((c) => c.id)); let recMonths = 0, enMonths = 0, migrIn = 0, migrOut = 0, movedM = 0; const tradeR: [number, number] = [1, 1], pairR: [number, number] = [1, 1];
  const S = (): Set<string> => new Set<string>(), seen = { disp: S(), hard: S(), tw: S(), debt: S(), other: S(), sanc: S(), fta: S(), vote: S(), veto: S(), summit: S() };
  const badNum = (x: unknown, p: string): string | null => { if (typeof x === 'number') return Number.isFinite(x) ? null : p; if (!x || typeof x !== 'object') return null; for (const k of Object.keys(x)) { const b = badNum((x as Record<string, unknown>)[k], p + '.' + k); if (b) return b; } return null; };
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
    if (d % 30 === 15 && w.intl) {
      const I = w.intl; if (I.crises.some((x) => x.kind === 'recession' && !x.end)) recMonths++; if (I.crises.some((x) => x.kind === 'energy' && !x.end)) enMonths++;
      tradeR[0] = Math.min(tradeR[0], w.global.trade); tradeR[1] = Math.max(tradeR[1], w.global.trade); for (const k in I.trade) { pairR[0] = Math.min(pairR[0], I.trade[k]); pairR[1] = Math.max(pairR[1], I.trade[k]); }
      for (const k in I.migr) { migrIn = Math.max(migrIn, I.migr[k]); migrOut = Math.min(migrOut, I.migr[k]); } let fl = 0; for (const k in I.flow) fl += I.flow[k]; movedM = Math.max(movedM, fl / 1000);
      if (I.disputes.filter((x) => !x.over).length > 12) faults.push(`${iso(w.day)}: tizenkettőnél több nyitott diplomáciai vita`);
      // a tárolt listák korlátosak (a régi tételek kiesnek), ezért az összesítés havonta gyűjti, ami a játék során valaha előfordult
      for (const x of I.disputes) { seen.disp.add(x.id); if (x.st >= 3) seen.hard.add(x.id); } for (const x of I.crises) (x.kind === 'tradewar' ? seen.tw : x.kind === 'debt' ? seen.debt : seen.other).add(x.id);
      for (const x of I.sanctions) if (!x.doc) seen.sanc.add(x.id); for (const x of I.pacts) if (x.kind === 'fta' && !x.doc && x.st === 'force') seen.fta.add(x.id);
      for (const v of I.eu.votes) { const k = v.day + '|' + v.title; seen.vote.add(k); if (!v.ok) seen.veto.add(k); } for (const x of I.summits) seen.summit.add(x.day + '|' + x.f);
      if (d % 360 === 15) { const b = badNum(I, 'intl'); if (b) faults.push(`${iso(w.day)}: nem véges szám a nemzetközi állapotban (${b})`); }
    }
  }
  for (const [k, [a, b]] of Object.entries(range)) if (a < LIMITS[k][1] || b > LIMITS[k][2]) faults.push(`${LIMITS[k][0]} a tartományon kívül: ${a.toFixed(1)}…${b.toFixed(1)}`);
  let flips = 0, streak = elections.length ? 1 : 0, run = 1; for (let i = 1; i < elections.length; i++) { if (elections[i].win !== elections[i - 1].win) { flips++; run = 1; } else run++; streak = Math.max(streak, run); }
  const chron: Record<string, number> = {}; for (const c of n.chron ?? []) chron[c.kind] = (chron[c.kind] ?? 0) + 1;
  let intl: LongRun['intl']; const I = w.intl;
  if (I) {
    const log: Record<string, number> = {}; for (const x of I.log) log[x.k] = (log[x.k] ?? 0) + 1; const kb = JSON.stringify(I).length / 1024;
    if (pairR[0] < 0.04 || pairR[1] > 1.9) faults.push(`kétoldalú kereskedelmi szorzó a tartományon kívül: ${pairR[0].toFixed(2)}…${pairR[1].toFixed(2)}`); if (tradeR[0] < 0.8 || tradeR[1] > 1.25) faults.push(`a világkereskedelem mutatója a tartományon kívül: ${tradeR[0].toFixed(3)}…${tradeR[1].toFixed(3)}`);
    if (kb > 700) faults.push(`a nemzetközi állapot mérete ${kb.toFixed(0)} kB`); if (migrIn > 0.021) faults.push(`az érkezők és a visszatérők együttes éves üteme ${(migrIn * 1000).toFixed(1)}‰, a két felső korlát összege fölött`);
    intl = { log, eu: Object.values(w.countries).filter((c) => c.orgs.includes('EU')).length, joined: Object.values(w.countries).filter((c) => c.orgs.includes('EU') && !euStart.has(c.id)).map((c) => c.id), votes: seen.vote.size, vetoes: seen.veto.size, sanc: I.sanctions.filter((x) => !x.ended).length, sancNew: seen.sanc.size,
      disputes: seen.disp.size, hard: seen.hard.size, tradewars: seen.tw.size, debt: seen.debt.size, recMonths, enMonths, trade: tradeR, pair: pairR, migrIn, migrOut, movedM,
      newsShare: n.news.filter((x) => (x.data as { intl?: string } | undefined)?.intl).length / Math.max(1, n.news.length), kb, summits: seen.summit.size, pacts: seen.fta.size };
  }
  const pat = n.news.map((x) => x.title.replace(/\d+([,.]\d+)?/g, '#')), cnt = new Map<string, number>(); for (const t of pat) cnt.set(t, (cnt.get(t) ?? 0) + 1);
  return {
    country, years, seed, secs: (performance.now() - t0) / 1000, saveMb: JSON.stringify(w).length / 1048576, range, faults, elections, flips, streak, leadChanges, govs: n.government?.no ?? 0,
    oldShare: n.mps.filter((m) => start.has(m.party)).length / Math.max(1, n.mps.length), oldVotes: ((): number => { const e = [...n.elections].reverse().find((x) => x.kind === 'parliament' && x.simulated); if (!e) return 1; let o = 0, t = 0; for (const k in e.list) { t += e.list[k]; if (start.has(k)) o += e.list[k]; } return t > 0 ? o / t : 1; })(), newLed, chron, titles: new Set(n.news.map((x) => x.title)).size / Math.max(1, n.news.length), topTitle: (1000 * Math.max(0, ...cnt.values())) / Math.max(1, pat.length),
    noGov, maxPerYear: Math.max(0, ...Object.values(perYear)), activeParties: n.parties.filter((p) => p.active).length, allParties: n.parties.length,
    geo: ((): number => { const ids = n.parties.filter((p) => p.active && !isResidual(p)).map((p) => p.id); if (n.cons.length <= 3 || !ids.length) return 1;
      const G = geoSpread(n, ids), g0 = n.effect.geo0 ?? GEO_MIN; let a = 0, b = 0; ids.forEach((_, i) => { if (G.nat[i] >= 0.05 && G.sd[i] > 0) { a += G.nat[i] * G.sd[i] / (g0 * geoSize(G.nat[i])); b += G.nat[i]; } }); return b > 0 ? a / b : 1; })(),
    ...(intl ? { intl } : {}),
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
    `  a kezdő pártok mandátumaránya a végén ${Math.round(r.oldShare * 100)}%, szavazataránya az utolsó választáson ${Math.round(r.oldVotes * 100)}%, új párt adott kormányfőt: ${r.newLed ? 'igen' : 'nem'}, pártok ${r.activeParties} aktív / ${r.allParties} összes`,
    `  krónika: ${Object.entries(r.chron).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${HU[k] ?? k} ${v}`).join(', ')}`,
    `  eltérő hírcím ${Math.round(r.titles * 100)}%, a leggyakoribb címminta ${r.topTitle.toFixed(1)}/1000 hír, leghosszabb idő működő kormány nélkül ${r.noGov} nap, legtöbb választás egy évben ${r.maxPerYear}`,
    `  körzetek közti különbség a célértékhez mérve ${r.geo.toFixed(2)} (1 körül megmaradt, 0,5 alatt a körzetek egyformák)`,
    ...(r.intl ? [`  nemzetközi: EU ${r.intl.eu} tag${r.intl.joined.length ? ` (+${r.intl.joined.join(', ')})` : ''}, tanácsi szavazás ${r.intl.votes} (elbukott ${r.intl.vetoes}), szankció ${r.intl.sanc} él / ${r.intl.sancNew} új, vita ${r.intl.disputes} (ellenlépésig ${r.intl.hard}), kereskedelmi háború ${r.intl.tradewars}, adósságválság ${r.intl.debt}, visszaesés ${r.intl.recMonths} hó, energiaválság ${r.intl.enMonths} hó, új szabadkereskedelmi megállapodás ${r.intl.pacts}, csúcs ${r.intl.summits}`,
      `  világkereskedelem ${r.intl.trade[0].toFixed(3)}…${r.intl.trade[1].toFixed(3)}, kétoldalú szorzó ${r.intl.pair[0].toFixed(2)}…${r.intl.pair[1].toFixed(2)}, vándorlás: legnagyobb befogadás ${(r.intl.migrIn * 1000).toFixed(1)}‰/év, legnagyobb elvándorlás ${(r.intl.migrOut * 1000).toFixed(1)}‰/év, csúcsév ${r.intl.movedM.toFixed(2)} M fő; nemzetközi hírek aránya ${Math.round(r.intl.newsShare * 100)}%, állapot ${r.intl.kb.toFixed(0)} kB; események: ${Object.entries(r.intl.log).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ')}`] : []),
  ].join('\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [country = 'HUN', years = '25', seeds = '3', scenario] = process.argv.slice(2); let bad = 0;
  for (let s = 1; s <= +seeds; s++) { const r = longRun(country, +years, `hosszu${s}`, scenario); console.log(describe(r)); bad += r.faults.length; }
  process.exitCode = bad ? 1 : 0;
}
