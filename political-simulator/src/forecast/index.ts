/**
 * Választási elemző üzemmód: a játéktól elkülönített statisztikai modell a hivatalos magyar országgyűlési választási adatokon.
 * Nem olvas játékállapotot, és eredménye nem előrejelzés. Leírás: docs/ELEMZO_UZEMMOD.md.
 */
import { backtests } from './backtest.ts';
import type { Prep } from './model.ts';
import type { Uncertainty } from './types.ts';

export * from './types.ts';
export * from './data.ts';
export * from './seats.ts';
export * from './model.ts';
export * from './backtest.ts';
export * from './polls.ts';
export * from './scenario.ts';
export * from './names.ts';

/** A kutatási hiba alapértéke (2,5 százalékpont egy 50 százalékos pártnál): feltevés, nem mért adat. */
export const DEFAULT_POLL_SD = 0.025;
/** Alapbeállítás: a körzeti eltérés a visszamérésekből becsült, az országos hiba a felhasználó feltevése. */
export function defaultUncertainty(): Uncertainty { const { cal } = backtests(); return { sims: 2000, seed: '1', pollSd: DEFAULT_POLL_SD, nEff: 0, g: cal.g, r: cal.r, l: cal.l }; }

/** Minden eredménynézeten megjelenő rövid tájékoztatás. */
export const DISCLAIMER: string[] = [
  'Ez statisztikai modell, nem előrejelzés. A Nemzeti Választási Iroda hivatalos eredményeiből és az általad megadott országos arányokból (vagy az általad bevitt kutatásokból) számol; azt mutatja meg, mi következne ezekből a feltevésekből, nem azt, hogy mi fog történni.',
  'A sáv a futások középső 90 százalékát jelöli (5–95. percentilis): a modell saját feltevései mellett tízből kilenc futás ide esett. A valószínűség a futások aránya, nem a valóságos esély mértéke.',
];
const pc = (x: number, d = 1): string => (100 * x).toFixed(d).replace('.', ',');
/** A futás feltevéseinek felsorolása: mi a felhasználó döntése, mi a modell része, mi becsült adatból. */
export function assumptionsOf(P: Prep, u: Uncertainty, source: string): { user: string[]; model: string[]; estimated: string[] } {
  const s = P.scn, cal = backtests().cal, user: string[] = [], model: string[] = [], estimated: string[] = [], KIND = { flat: 'nincs körzeti minta (mindenütt az országos arány)', uniform: 'egyenletes inga', proportional: 'arányos inga' };
  user.push(`Országos arányok (${source}): ${s.parties.map((p) => `${p.name} ${pc(p.share)} %`).join(', ')}; egyéb ${pc(P.T[P.K])} %.`);
  user.push(`Az országos arány hibájának szórása: ${pc(u.pollSd)} százalékpont egy 50 százalékos pártnál${u.nEff > 0 ? `, ehhez adódik a kutatások mintavételi hibája (tényleges minta: ${Math.round(u.nEff)} fő)` : ''}. Ez nem mért adat.`);
  for (const e of P.ent) if (e.members.length > 1) user.push(`Közös egyéni jelöltek: ${e.name}; a szavazók ${pc(e.transfer, 0)} százaléka szavaz a közös jelöltre, a többi az egyéni szavazástól távol marad.`);
  for (const p of s.parties) if (p.id.includes('+')) user.push(`Közös lista: ${p.name} (${p.parties} párt, ${p.parties >= 3 ? 15 : p.parties === 2 ? 10 : 5} százalékos küszöb).`);
  if ((s.turnout ?? 1) !== 1) user.push(`Az érvényes szavazatok száma a ${s.base}. évi ${pc(s.turnout ?? 1, 0)} százaléka. A modell nem tételez fel összefüggést a részvétel és a pártok aránya között: a részvétel csak a levélszavazatok és a nemzetiségi listák súlyát változtatja.`);
  if ((s.mailScale ?? 1) !== 1) user.push(`A levélszavazatok száma a ${s.base}. évi ${pc(s.mailScale ?? 1, 0)} százaléka.`);
  const cg = Math.abs(u.g - cal.g) + Math.abs(u.r - cal.r) + Math.abs(u.l - cal.l) > 1e-9; if (cg) user.push(`A körzeti eltérés szórását a becsült értékről (${pc(cal.g)} / ${pc(cal.r)} / ${pc(cal.l)}) átállítottad.`);
  model.push(`Körzeti minta: a ${s.base}. évi választás ${P.pattern === 'list' ? 'körzetenkénti listás szavazatai' : 'egyéni jelöltjeinek szavazatai (körzetenkénti listás adat ehhez a választáshoz nincs közzétéve egy fájlban)'}.`);
  model.push(`Inga pártonként: ${s.parties.map((p, i) => `${p.name}: ${KIND[P.kind[i]]}`).join('; ')}.`);
  model.push('A jelölt a körzetben a pártja listás arányát kapja; független és a felsorolásban nem szereplő jelölt nem nyerhet körzetet.');
  model.push(`A levélszavazatok megoszlása és a nemzetiségi listák szavazatszáma a ${s.base}. évi; a közös jelölt töredékszavazatai a tagok országos aránya szerint oszlanak meg.`);
  estimated.push(`A jelöltek körzeti eltérése a visszamérésekből becsült: országos összetevő ${pc(u.g)}, megyei ${pc(u.r)}, körzeti ${pc(u.l)} százalékpont egy 50 százalékos jelöltnél (${cal.n} körzeti megfigyelés két választásból). A becslés kevés választáson alapul, és a jelöltállítás szerkezetének változását nem tartalmazza.`);
  return { user, model, estimated };
}
