/**
 * A földgömb megvilágítása. A Nap deklinációja (melyik félteke kap több fényt) a szimulált napból pontosan következik.
 * A napszakot a motor nem számolja (egész napokkal dolgozik): a Nap földrajzi hosszúsága csak megjelenítés, ezért óraidő sehol nem íródik ki belőle.
 */
const R = Math.PI / 180;
const clamp = (x: number, a: number, b: number): number => Math.max(a, Math.min(b, x));
/** szögkülönbség −180…180 fok közé hozva */
export const wrap = (d: number): number => ((((d + 180) % 360) + 360) % 360) - 180;
export const smooth = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** A Nap deklinációja fokban, déli 12 órára (UT). `day`: napok 1970. január 1. óta. Kis pontosságú csillagászati közelítés, hibája 0,02 fok alatt van. */
export function declination(day: number): number {
  const n = day + 0.5 - 10957.5, L = 280.46 + 0.9856474 * n, g = (357.528 + 0.9856003 * n) * R, lam = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * R;
  return Math.asin(Math.sin((23.439 - 4e-7 * n) * R) * Math.sin(lam)) / R;
}

/** A Nap magasságának szinusza a hely fölött; `off`: a hely és a Nap hosszúságának különbsége fokban. */
export const sunHeight = (lat: number, dec: number, off: number): number => Math.sin(lat * R) * Math.sin(dec * R) + Math.cos(lat * R) * Math.cos(dec * R) * Math.cos(off * R);

/** Nyugalmi eltérés: a nézet közepe még megvilágított, de az éjszakai oldal is látszik. Télen, magas szélességen a Nap közelebb áll a hely délköréhez. */
export function restOffset(lat: number, dec: number): number {
  const c = Math.cos(lat * R) * Math.cos(dec * R), x = c < 1e-3 ? 1 : (0.42 - Math.sin(lat * R) * Math.sin(dec * R)) / c;
  return clamp(Math.acos(clamp(x, -1, 1)) / R, 18, 64);
}

/** ezen az eltérésen a lassú sodródás megáll: a nézet közepén ekkor esteledik */
const DUSK = 86;
/** a napszak lassú, díszítő mozgása, fok másodpercenként (egy teljes kör 50 perc volna) */
const DRIFT = 0.12;
/** a deklináció kijelzett változásának legnagyobb sebessége: gyorsított játéknál sem villódzik a fény */
const SEASON = 8;

export class Daylight {
  /** a Nap alatti pont hosszúsága és szélessége fokban */ lon = -40; dec = 0;
  private aimLon: number | null = null; private held = 0;
  /** új úti cél: ha ott most éjszaka volna, a fény is odafordul */
  aim(lon: number, lat: number): void { const best = restOffset(lat, this.dec), off = wrap(lon - this.lon); this.aimLon = Math.abs(off) <= best + 6 ? null : lon - best; }
  reset(lon: number, lat: number, day: number): void { this.dec = declination(day); this.lon = lon - restOffset(lat, this.dec); this.aimLon = null; }
  /** a nap változásakor kell-e új kép: a kijelzett és a valódi deklináció eltérése fokban */
  behind(day: number): number { return Math.abs(declination(day) - this.dec); }

  /** Egy lépés. `ease`: a kamera csillapítása (1 = ugrás); igazat ad, ha a fény még úton van a célja felé (a sodródás nem számít ennek). */
  step(dt: number, o: { day: number; view: { lon: number; lat: number }; spin: number; ease: number; drift: boolean; still: boolean }): boolean {
    const want = declination(o.day), gap = want - this.dec; let busy = false; this.lon += o.spin * dt;
    if (o.still) { this.held -= dt; if (this.held <= 0 && Math.abs(gap) > 0.01) { this.dec = want; this.held = 1; } busy = Math.abs(want - this.dec) > 0.01; }
    else { this.dec += clamp(gap * o.ease, -SEASON * dt, SEASON * dt); if (Math.abs(gap) < 0.02) this.dec = want; busy = Math.abs(want - this.dec) > 0.25; }
    if (this.aimLon !== null) { const d = wrap(this.aimLon - this.lon); this.lon += d * o.ease; if (Math.abs(d) < 0.3 || o.ease >= 1) this.aimLon = null; else busy = true; }
    else if (o.drift && this.drifts(o.view.lon)) this.lon -= DRIFT * dt;
    return busy;
  }
  /** látszhat-e éjszakai terület ebből a nézetből (különben a városi fényeket ki sem rajzoljuk) */
  nightIn(lon: number, lat: number, dist: number): boolean { return Math.asin(clamp(sunHeight(lat, this.dec, lon - this.lon), -1, 1)) / R - Math.min(75, Math.acos(Math.min(1, 1 / dist)) / R, ((dist - 1) * 0.65) / R + 1) < 4; }
  /** van-e még hova sodródnia a fénynek ebből a nézetből */
  drifts(lon: number): boolean { return wrap(lon - this.lon) < DUSK; }
}

/** a települések éjszakai fényudvara: sugár kilométerben és erősség a népességből (ezer fő) */
export const lampOf = (pop: number): [number, number] => [2.2 + 12 * Math.sqrt(pop / 1000) + 8 * Math.min(1, pop / 9000), 0.08 + 0.85 * Math.min(1, (pop / 2000) ** 0.35)];
