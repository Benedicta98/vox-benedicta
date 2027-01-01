/** Az önműködő képminőség döntései: kezdő fokozat az eszköz fajtájából, léptetés a rajzolás mért idejéből, képpontkeret. Tiszta logika, böngésző nélkül is futtatható. */

/** amit az eszközről tudni lehet; a hiányzó adat nem számít */
export interface Device { /** érintőképernyős, és a rövidebb oldal telefonnyi */ phone: boolean; touch: boolean; cores?: number; memory?: number; /** a grafikus meghajtó neve, ha a böngésző elárulja */ gpu?: string }
export interface Start { tier: 0 | 1 | 2; /** ameddig az önműködő mód felléphet */ top: 0 | 1 | 2; scale: number }
/** Telefonon a legalacsonyabb fokozat a kezdet és a közepes a felső határ; szoftveres rajzolásnál a legkisebb felbontás is. */
export function startTier(d: Device): Start {
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(d.gpu ?? '')) return { tier: 0, top: 2, scale: 0.72 };
  if (d.phone) return { tier: 0, top: 1, scale: 1 };
  if ((d.memory ?? 8) <= 2 || (d.cores ?? 8) <= 2) return { tier: 0, top: 2, scale: 1 };
  return { tier: 1, top: 2, scale: 1 };
}
export function readDevice(gl: WebGL2RenderingContext | null): Device {
  const n = navigator as Navigator & { deviceMemory?: number }, touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  let gpu = ''; try { const x = gl?.getExtension('WEBGL_debug_renderer_info'); gpu = String(gl?.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? ''); } catch { /* a böngésző elrejti */ }
  return { touch, phone: touch && Math.min(screen.width, screen.height) < 600, cores: n.hardwareConcurrency, memory: n.deviceMemory, gpu };
}

/** A rajzvászon felbontása a CSS-képponthoz képest: a kijelző sűrűsége, a fokozat felső határa, a túlmintavétel és a teljes képpontkeret közül a legszorosabb. */
export function pixelRatio(w: number, h: number, dpr: number, scale: number, q: { dpr: number; ss: number; px: number }): number {
  return Math.min(Math.min(q.dpr, (dpr || 1) * q.ss) * scale, Math.sqrt(q.px / Math.max(1, w * h)));
}

/** legfeljebb ennyi ezredmásodperc lehet egy kép rajzolása, mielőtt a fokozat csökken; ez alatt számít gyorsnak */
export const SLOW = 46, FAST = 19;
/**
 * A minőség léptetése. Bemenete a rajzolás ideje (kiadás és a grafikus egység munkája), nem a képkockák távolsága: a szimuláció és a felület ideje nem számít bele.
 * Ha egy fellépés után hamar vissza kell lépni, a következő kísérlet kétszer annyi gyors képet vár, így a minőség nem ingázik.
 */
export class Governor {
  tier: number; scale: number; top: number; cost = 16; private fast = 0; private need = 420; private since = 1e9;
  constructor(s: Start) { this.tier = s.tier; this.scale = s.scale; this.top = s.top; }
  /** új mérés; igaz, ha a beállítás változott */
  sample(ms: number): boolean {
    const d = Math.min(4000, ms); this.cost += (d - this.cost) * (d > 400 ? 0.7 : 0.08); this.since++;
    if (this.cost > SLOW) {
      this.fast = 0; if (this.scale > 0.72) this.scale *= 0.85; else if (this.tier > 0) { this.tier--; this.scale = 0.9; } else if (this.scale > 0.5) this.scale = 0.5; else return false;
      if (this.since < 900) this.need = Math.min(6720, this.need * 2); this.since = 1e9; this.cost = 24; return true;
    }
    if (this.cost >= FAST) { this.fast = Math.max(0, this.fast - 2); return false; }
    if (++this.fast <= this.need) return false;
    this.fast = 0; if (this.scale < 0.98) this.scale = Math.min(1, this.scale / 0.85); else if (this.tier < this.top) this.tier++; else return false;
    this.since = 0; return true;
  }
  /** a gép láthatóan nem bírja: azonnal a legkisebb beállítás */
  floor(): boolean { if (this.tier === 0 && this.scale <= 0.55) return false; this.tier = 0; this.scale = 0.55; this.fast = 0; this.since = 1e9; return true; }
}

/**
 * Egy kép valódi rajzolási ideje: a parancsok kiadása, plusz az idő, amíg a grafikus egység elkészül velük (a jelző, „fence” teljesüléséig).
 * A jelző állapotát a következő képkocka legelején, még a szimuláció előtt kérdezzük le. Ha akkor nincs kész, és közben a fő szál mással is dolgozott, az a munka levonódik,
 * de az érték sosem kisebb annál, ameddig a grafikus egység bizonyosan dolgozott.
 */
export class FrameClock {
  private sync: WebGLSync | null = null; private at = 0; private js = 0; private low = 0; private busy = 0;
  get open(): boolean { return !!this.sync; }
  submit(gl: WebGL2RenderingContext, js: number): void { if (this.sync) return; this.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); this.at = performance.now(); this.js = js; this.low = 0; this.busy = 0; }
  /** a fő szál más munkája a jelző kiadása óta */
  other(ms: number): void { this.busy += ms; }
  poll(gl: WebGL2RenderingContext, now = performance.now()): number | null {
    if (!this.sync) return null; const t = now - this.at, done = gl.getSyncParameter(this.sync, gl.SYNC_STATUS) === gl.SIGNALED;
    if (!done && t < 4000) { this.low = t; return null; } gl.deleteSync(this.sync); this.sync = null; return this.js + Math.max(this.low, t - this.busy);
  }
  drop(): void { this.sync = null; }
}
