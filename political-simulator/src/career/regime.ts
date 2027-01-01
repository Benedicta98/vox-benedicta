/**
 * A játékos és a hatalom: a hatalmi lépések felajánlása, végrehajtása, és a tisztség elvesztése töréskor.
 *
 * Elv (s3-design.md 10. szakasz): ha a hatalom a játékosé, a program egyetlen hatalmi lépést sem hajt végre helyette. A motor sorsolása kártyát nyit (`Situation.reg`, `def: 'no'`); a hallgatás nem. A válaszkor ugyanaz a
 * feltétel újra lefut. A kormányzati képernyő listája és a kártya ugyanazt a `perform` függvényt hívja, ezért a visszajátszás is egyezik.
 *
 * Ide kerül (P2 csomag): a lépések feltételei és esélyei a motor saját képleteiből (regime.ts: aimOf, seizeHazard, annulChance; court.ts), a kártyák szövege, a `perform`, a `loseOffice` és a 10.2 szakasz helyzetei.
 *
 * MOST: senkinél nincs felajánlható lépés. Ezt a modult még senki nem hívja.
 */
import type { PowerStep, RegimeStep, World } from '../world/types.ts';

// —— állandók ——
/** A listáról indított, sikertelen hatalmi lépés ára. MODELLFELTEVÉS, nincs rá dokumentált adat (s3-design.md 10.1; s3-lead.md D5): `mob`: a mozgósítás növekménye × (0,3 + civil társadalom), `years`: ennyi évig nincs újabb kísérlet. */
export const FAILED = { mob: 0.1, years: 2 };
// —— az állandók vége ——

/** egy lépés állapota a listán: elérhető-e most, a kimondott esélye (0…1) és az okok */
export interface StepState { step: RegimeStep; open: boolean; chance: number; why: string[] }
/** az elutasítások nyilvántartásának kulcsa (`Nation.offers`) */
export const stepKey = (k: PowerStep, a?: number): string => (a === undefined ? k : `${k}:${a}`);
/** a játékosé-e a hatalom: kormányfő (elnöki rendszerben elnök), vagy egy zárt rend vezetője */
export function holdsPower(_w: World): boolean { return false; }
/** a játékos számára létező lépések a pillanatnyi állapotukkal */
export function stepsOf(_w: World): StepState[] { return []; }
/** a motor lépni készül a játékos helyett: kártya nyílik, és a lépés elmarad; igaz, ha megnyílt */
export function offer(_w: World, _s: RegimeStep, _why: string[]): boolean { return false; }
/** a lépés végrehajtása a feltételek újbóli ellenőrzésével; magyar hibaüzenet, vagy null, ha megtörtént */
export function perform(_w: World, _s: RegimeStep): string | null { return 'Ez a lépés most nem érhető el.'; }
/** a tisztség elvesztése töréskor, az egyetlen helyen: bejegyzés a naplóban, jelzés a postaládában, kártya */
export function loseOffice(_w: World, _text: string): void { throw new Error('loseOffice: a hatalmi lépések játékosoldala még nem készült el (P2 csomag)'); }
