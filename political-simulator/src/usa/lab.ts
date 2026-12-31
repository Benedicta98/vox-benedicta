/**
 * Mérőkörnyezet: a mély modell önálló léptetése a világ többi részének szimulációja nélkül (kalibrációhoz, hosszú futásokhoz, Monte Carlo-elemzéshez).
 * A gazdaságot itt nem a világmodell adja, hanem egy egyszerű, külső ciklusmodell (bővülés és visszaesés váltakozása), amely csak a mérést szolgálja:
 * a játékban a mély modell mindig a motor valódi gazdasági és közhangulati állapotát olvassa. A közhangulat képlete a motor háttérországokra használt képletét követi.
 */
import type { World } from '../world/types.ts';
import { ymd } from '../core/calendar.ts';
import { clamp } from './util.ts';
import { rngOf } from '../game/context.ts';
import { usDay, usMonth } from './index.ts';

export interface LabOpts {
  /** gazdasági pálya: `cycle` üzleti ciklusok visszaesésekkel (alapértelmezés), `flat` állandó növekedés */
  eco?: 'cycle' | 'flat';
  /** minden hónap végén meghívott megfigyelő (mérésekhez) */
  each?: (w: World) => void;
}

/** A külső gazdasági pálya egy havi lépése (csak a mérőkörnyezetben). */
export function labEconomy(w: World, mode: 'cycle' | 'flat' = 'cycle'): void {
  const c = w.countries.USA; if (!c) return;
  const e = c.eco, L = c.lever, r = rngOf(w, 'us:lab');
  // a kormányváltás hatása a játékban a motor dolga (link.ts, world/diplomacy.ts); itt ugyanaz a képlet: a kopás újraindul, a közhangulat 7 ponttal javul, ha az elnöki tisztség másik párthoz kerül
  const hold = w.us?.x?.voters?.hold; if (hold && c.govSince !== hold.d) { if (hold.d > w.us!.d0) c.satisfaction = clamp(c.satisfaction + 7, 5, 90); c.govSince = hold.d; }
  if (mode === 'flat') { e.growth = 0.021; e.unemp = e.nairu; e.infl = e.target; }
  else {
    // visszaesés: átlagosan hét és fél évente, 8–18 hónapig
    let rec = L.usLabRec ?? 0;
    if (rec > 0) rec--; else if (r.f() < 1 / 90) rec = r.int(8, 18);
    L.usLabRec = rec;
    const target = rec > 0 ? -0.018 : 0.026;
    e.growth += (target - e.growth) * 0.22 + r.n(0, 0.0035);
    e.unemp = clamp(e.unemp - 0.045 * (e.growth - 0.022) + (e.nairu - e.unemp) * 0.012 + r.n(0, 0.0006), 0.025, 0.16);
    if (r.f() < 1 / 260) L.usLabInf = 0.035;
    const push = (L.usLabInf = (L.usLabInf ?? 0) * 0.93);
    e.infl = clamp(e.infl + (e.target + push + 0.3 * (e.nairu - e.unemp) - e.infl) * 0.07 + r.n(0, 0.0012), -0.01, 0.15);
  }
  e.confidence = clamp(0.5 + 6 * (e.growth - 0.02) - 2.5 * (e.unemp - e.nairu), 0, 1);
  // a közhangulat a motor háttérországokra használt képletével (world/diplomacy.ts), a kormányzás kopásával együtt
  const aim = clamp(49 + 300 * (e.growth - 0.02) - 130 * Math.max(0, e.infl - e.target - 0.012) - 120 * (e.unemp - e.nairu) - 9 * clamp((w.day - c.govSince) / 2200, 0, 1), 8, 82);
  c.satisfaction = clamp(c.satisfaction + (aim - c.satisfaction) * 0.07 + r.n(0, 0.7), 5, 90);
  c.stability = clamp(c.stability + (0.22 + 0.72 * e.trust + 0.004 * (c.satisfaction - 48) - c.stability) * 0.05 + r.n(0, 0.004), 0.03, 0.98);
}

/** Egy nap a mérőkörnyezetben: a naptár, a havi és a napi lépés a motor sorrendjében. */
export function labStep(w: World, o: LabOpts = {}): void {
  w.day++;
  if (ymd(w.day).d === 1) { labEconomy(w, o.eco ?? 'cycle'); usMonth(w); if (o.each) o.each(w); }
  usDay(w);
}

/** A mély modell futtatása `years` éven át a világ többi része nélkül. */
export function labRun(w: World, years: number, o: LabOpts = {}): void {
  const end = w.day + Math.round(years * 365.25);
  while (w.day < end) labStep(w, o);
}
