/**
 * Mozgás-beállítás: a felület, a földgömb, a térképek és a 3D-jelenetek közös kapcsolója.
 * „auto” = a rendszer „csökkentett mozgás” beállítását követi. A szimulációt nem érinti: csak azt szabályozza, mi mozog a képernyőn.
 *   full: minden animáció; less: nincs díszítő mozgás (lassú forgás, sodródó felhők, lebegő kamera, számpörgés), az átmenetek rövidek;
 *   off: semmi nem animál, az állapotok ugrással váltanak.
 */
export type Motion = 'auto' | 'full' | 'less' | 'off';
let level: Motion = 'auto';
const sys = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
/** a ténylegesen érvényes szint (az „auto” feloldva) */
export const motionLevel = (): 'full' | 'less' | 'off' => (level === 'auto' ? (sys() ? 'less' : 'full') : level);
export const getMotion = (): Motion => level;
export const setMotion = (m: Motion): void => { level = m; if (typeof document !== 'undefined') document.documentElement.dataset.motion = motionLevel(); };
/** nincs díszítő mozgás (less vagy off) */
export const calm = (): boolean => motionLevel() !== 'full';
/** semmi nem animál (off): az átmenetek helyett ugrás */
export const still = (): boolean => motionLevel() === 'off';
