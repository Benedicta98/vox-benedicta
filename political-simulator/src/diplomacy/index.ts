/**
 * Dinamikus nemzetközi kapcsolatok: a részmodulok összekötése.
 *
 * Havonta: a kormányok külpolitikai iránya (kormányváltáskor változik), az együttműködési formátumok, az ENSZ szavazása az új háborúkról,
 * szankciók, viták, megállapodások, válságok, vándorlás, bővítés, végül a kereskedelmi szorzók és a világkereskedelem mutatója.
 * Naponta: az Európai Unió Tanácsának esedékes szavazásai és a csúcstalálkozók.
 * A modul saját véletlenszám-folyamot használ ('intl'), így a futás ugyanabból az állapotból mindig ugyanazt adja.
 */
import type { Intl, World } from '../world/types.ts';
import { rngOf } from '../game/context.ts';
import { isNation } from '../usa/util.ts';
import { clamp } from '../core/dmath.ts';
import type { Rng } from '../core/rng.ts';
import { dist, euList, intlOf } from './state.ts';
import { presidencyDoc, presidencySim } from './seed.ts';
import { stepCouncil } from './council.ts';
import { stepSanctions } from './sanctions.ts';
import { stepDisputes } from './disputes.ts';
import { pactGov, stepPacts, stepTrade } from './trade.ts';
import { stepCrises } from './crises.ts';
import { stepMigration } from './migration.ts';
import { stepFormats, unVote } from './formats.ts';
import { enlargeGov, stepEnlarge } from './enlarge.ts';
import { SUMMITS, nextDate, stepSummits } from './summits.ts';

/** Az EU Tanácsának soros elnöke: a dokumentált beosztás, utána a modell körforgása. */
export function presidency(w: World): string | undefined {
  const M = euList(w).map((c) => c.id); if (M.length < 6) return undefined;
  const d = presidencyDoc(w.day); return (d && M.includes(d) ? d : presidencySim(w.day, M)) ?? undefined;
}
/** Az állapot létrehozása (új játék, vagy régi mentés első hónapja): a dokumentált tételek, a formátumok kezdő összetartása, a csúcsok naptára. */
export function initIntl(w: World): Intl {
  if (w.intl) return w.intl;
  const I = intlOf(w);
  stepFormats(w, true);
  for (const f of SUMMITS) I.next[f] = nextDate(f, w.day - 1);
  const p = presidency(w); if (p) I.eu.pres = p;
  return I;
}
/** Kormányváltások: az új kormány külpolitikai iránya a szimuláció értéke; a játszott országé az uniós viszonyából adódik. */
function governments(w: World, I: Intl, r: Rng): void {
  for (const c of Object.values(w.countries)) {
    if (isNation(w, c.id)) {
      const t = clamp((w.nation.effect.euRel ?? 0) / 40, -1, 1), was = I.fp[c.id] ?? 0, now = Math.round((was + (t - was) * 0.25) * 1000) / 1000;
      if (Math.abs(now) > 0.004) I.fp[c.id] = now; else delete I.fp[c.id]; I.gov[c.id] = c.govNo; continue;
    }
    if (I.gov[c.id] === undefined) { I.gov[c.id] = c.govNo; continue; }
    if (c.govNo === I.gov[c.id]) continue;
    const was = I.fp[c.id] ?? 0, now = Math.round(clamp(0.3 * was + r.n(0, 0.45), -1, 1) * 1000) / 1000;
    I.fp[c.id] = now; I.gov[c.id] = c.govNo; pactGov(w, c.id, was, now); enlargeGov(w, c.id, now);
  }
}
/** Havi lépés. */
export function stepIntl(w: World): void {
  const I = initIntl(w), r = rngOf(w, 'intl');
  governments(w, I, r);
  const p = presidency(w); if (p) I.eu.pres = p; else delete I.eu.pres;
  stepFormats(w);
  for (const x of w.wars) if (x.intensity > 0 && x.un === undefined && x.since >= w.start) { unVote(w, x); if (euList(w).length >= 6 && (dist(x.b, 'BEL') < 3500 || dist(x.a, 'BEL') < 3500)) I.next['EUCO!'] = w.day + 12; }
  stepSanctions(w, r); stepDisputes(w, r); stepPacts(w, r); stepCrises(w); stepMigration(w); stepEnlarge(w, r); stepTrade(w);
}
/** Napi lépés. */
export function dayIntl(w: World): void {
  if (!w.intl) return;
  stepCouncil(w); stepSummits(w);
}
export { intlOf };
