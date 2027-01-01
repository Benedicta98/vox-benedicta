/** Interaktív 3D földgömb a saját megjelenítővel: rétegek összefogása, megvilágítás, kijelölés, tematikus színezés, képkocka. */
import { calm, still } from '../app/motion.ts';
import type { GL } from '../render/gl.ts';
import type { V3 } from '../render/math.ts';
import type { Renderer } from '../render/pipeline.ts';
import { GEO } from '../world/data.ts';
import { type Column, ColumnLayer } from './columns.ts';
import { GlobeCamera } from './camera.ts';
import type { Frame } from './frame.ts';
import { Daylight, smooth, wrap } from './light.ts';
import { LineLayer } from './lines.ts';
import { type Arc, ArcLayer } from './arcs.ts';
import { Markers, PING, type Ping } from './markers.ts';
import { sph } from './mesh.ts';
import { oevkAt, rangeOf, regionAt } from './pick.ts';
import { Sky } from './sky.ts';
import { type Paint, Surface } from './surface.ts';

export { NREG, OEVK, oevkAt, rangeOf, regionAt } from './pick.ts';
export type { GlobeView } from './camera.ts';
export type { Ping } from './markers.ts';

/** a folyamatos díszítő mozgás képkockaköze ezredmásodpercben (legfeljebb kb. 30 kép másodpercenként) */
const IDLE_MS = 31;
/** ha a díszítő képkockák átlagos köze ennél hosszabb, a gép lassú: a díszítő mozgás egy időre leáll */
const SLOW_MS = 110, SLOW_REST = 60000;

export class Globe extends GlobeCamera {
  readonly r: Renderer; private gl: GL; private surface: Surface; private lines: LineLayer; private sky: Sky; private markers: Markers; private arcs: ArcLayer; private columns: ColumnLayer; ready = false;
  themeK = 0; themeGoal = 0; clouds = true; oevk = false; hoverRange: [number, number] = [-9, -9]; selCountry: string | null = null;
  pings: Ping[] = []; /** lassú forgás, fok másodpercenként (csak teljes mozgásbeállításnál érvényesül) */ spin = 0; dim = 0.62; /** a játszma országa: térképstílusban ez a kiemelt terület, ha nincs más kijelölve */ home: string | null = null;
  /** a legutóbb átadott ívek és oszlopok: a 3D-környezet elvesztése után az új földgömb ezekből áll helyre */ private arcList: Arc[] = []; private columnList: Column[] = [];
  readonly light = new Daylight(); private day = NaN; private flag = true; private idle = false; private seen = 0; private acc = 0; private gap = 30; private slowTill = 0; private air = 0; private tierWas = -1;
  constructor(r: Renderer) { super(); this.r = r; const gl = (this.gl = r.gl); this.surface = new Surface(gl, this.tier); this.lines = new LineLayer(gl); this.markers = new Markers(gl); this.arcs = new ArcLayer(gl); this.columns = new ColumnLayer(gl); this.sky = new Sky(gl); this.setDay(Date.now() / 864e5); }
  private get tier(): number { const q = this.r.q; return !q.ao ? 0 : q.msaa > 2 ? 2 : 1; }

  /** Kell-e új kép: kérésre, vagy ha esedékes a díszítő mozgás következő képkockája. */
  get dirty(): boolean { return this.flag || (this.idle && performance.now() - this.seen >= IDLE_MS && !calm()); }
  set dirty(v: boolean) { this.flag = v; }

  /** lépésekre bontott építés, hogy a felület közben ne fagyjon le */
  async build(step: (s: string, k: number) => Promise<void> | void = () => {}): Promise<void> {
    await step('Domborzat és éghajlat', 0.1); await this.surface.textures();
    await step('3358 közigazgatási egység', 0.35); this.surface.buildLand();
    await step('Országhatárok, folyók, tavak', 0.7); this.surface.buildWater(); this.lines.build(); this.surface.buildDistricts(); this.lines.buildDistricts();
    await step('Városok', 0.9); this.markers.build(); this.ready = true; this.dirty = true;
  }
  /** Egy korábbi földgömb állapotának átvétele (a 3D-környezet elvesztése után): nézet, fény, felhők, színezés módja, kijelölés. A régiók színét a hívó festi újra. */
  adopt(o: Globe): void {
    this.view = { ...o.view }; this.goal = { ...o.goal }; this.shift = [...o.shift]; this.sh = [...o.sh]; Object.assign(this.light, o.light); this.day = o.day; this.air = o.air;
    this.themeK = o.themeK; this.themeGoal = o.themeGoal; this.clouds = o.clouds; this.oevk = o.oevk; this.dim = o.dim; this.home = o.home; this.spin = o.spin; this.pings = o.pings; this.setArcs(o.arcList); this.setColumns(o.columnList); this.select(o.selCountry);
  }
  /** A szimulált nap (1970. január 1. óta): ebből következik a Nap deklinációja. Új képet csak akkor kér, ha a fény látszik és érdemben változott. */
  setDay(d: number): void { if (d === this.day) return; const first = Number.isNaN(this.day); this.day = d; if (first) this.light.reset(this.view.lon, this.view.lat, d); else if (this.nightK() > 0.02 && this.light.behind(d) > (this.tier ? 0.25 : 1)) this.dirty = true; }
  /** régiók (0…NREG−1) és körzetek (NREG+i) színe; null: domborzati nézet */
  paint(f: Paint | null): void { const g = f ? 1 : 0, ch = f ? this.surface.paint(f) : false; if (ch || g !== this.themeGoal) this.dirty = true; this.themeGoal = g; }
  select(c: string | null): void { if (c === this.selCountry) return; this.selCountry = c; this.lines.select(c); this.dirty = true; }
  hover(i: number, whole: boolean): void {
    let r: [number, number] = [-9, -9]; if (i >= 0) r = this.oevk ? [i, i] : whole ? rangeOf(GEO.regions[i].c) : [i, i]; if (r[0] === this.hoverRange[0] && r[1] === this.hoverRange[1]) return;
    this.hoverRange = r; this.lines.hover(i >= 0 && !this.oevk && !whole ? i : -1); this.dirty = true;
  }
  fly(lon: number, lat: number, dist: number): void { this.goal = { lon: this.view.lon + wrap(lon - this.view.lon), lat: Math.max(-85, Math.min(85, lat)), dist }; if (calm()) this.land(); else this.takeoff(); this.light.aim(lon, lat); this.spin = 0; this.dirty = true; }
  /** adatoszlopok (a teljes új készlet; üres: nincs) */
  setColumns(l: Column[]): void { this.columnList = l; this.columns.set(l); this.dirty = true; }
  /** eseményívek (a teljes új készlet) */
  setArcs(l: Arc[]): void { this.arcList = l; this.arcs.set(l); this.dirty = true; }
  /** egy ország határának egyszeri felvillanása */
  flash(c: string, color: V3): void { this.lines.flash(c, color); this.dirty = true; }
  /** egyszeri hullám egy friss esemény helyén */
  pulse(lon: number, lat: number, color: V3, size = 1): void { if (calm() || this.pings.length > 11) return; this.pings.push({ lon, lat, color, born: NaN, size }); this.dirty = true; }
  pick(x: number, y: number): number { const p = this.unproject(x, y); return p ? (this.oevk ? oevkAt(p[0], p[1]) : regionAt(p[0], p[1])) : -1; }

  /** az éjszakai sötétedés mértéke az adott magasságban és színezésnél */
  private nightK(): number { return (1 - this.themeK) * smooth(0.34, 1.25, this.view.dist - 1); }

  /** egy képkocka; igazat ad, ha még mozgásban van valami */
  draw(t: number, dt: number): boolean {
    if (!this.ready) return true; const now = performance.now(), since = now - this.seen, v = this.view, g = this.goal, r = this.r, off = still(), quiet = calm(), spin = quiet ? 0 : this.spin;
    // a tiszta díszítő forgás is legfeljebb 30 képet kap másodpercenként; a kihagyott idő a következő képhez adódik
    this.acc += dt; if (this.spin && !this.flag && (quiet || since < IDLE_MS)) return false; dt = this.acc; this.acc = 0;
    const real = Math.min(0.1, since / 1000), wasIdle = this.idle && !this.flag; this.seen = now; if (wasIdle && since < 2000) { this.gap += (since - this.gap) * 0.1; if (this.gap > SLOW_MS) { this.slowTill = now + SLOW_REST; this.gap = 30; } }
    const k = off ? 1 : 1 - Math.exp(-dt * (quiet ? 9 : 3.4)); this.w = r.w; this.h = r.h; g.lon += spin * dt;
    const fl = this.step(dt), mv = fl || Math.max(0, Math.abs(g.lon - v.lon) - (spin ? 2 : 0)) + Math.abs(g.lat - v.lat) > 0.0004 * v.dist || Math.abs(g.dist / v.dist - 1) > 0.0004; if (!fl) { const g = this.goal; v.lon += (g.lon - v.lon) * k; v.lat += (g.lat - v.lat) * k; v.dist = 1 + (v.dist - 1) * Math.exp(Math.log((g.dist - 1) / (v.dist - 1)) * k); }
    for (const i of [0, 1]) this.sh[i] += (this.shift[i] - this.sh[i]) * k; this.themeK += (this.themeGoal - this.themeK) * (off ? 1 : Math.min(1, dt * (quiet ? 12 : 5))); if (Math.abs(this.themeGoal - this.themeK) < 0.004) this.themeK = this.themeGoal; this.camera();
    const tier = this.tier, roll = !quiet && tier > 0 && now > this.slowTill; if (roll) this.air += real;
    const turn = this.light.step(dt, { day: this.day, view: g, spin, ease: k, drift: roll, still: off }) && this.nightK() > 0.02, F = this.frameOf(t, tier), cloud = this.sky.clouds(F);
    this.idle = roll && F.theme < 0.5 && (F.cl > 0.02 || (F.night > 0.05 && this.light.drifts(g.lon))); this.render(F, cloud); this.flag = this.tierWas !== tier; this.tierWas = tier;
    return mv || turn || Math.abs(this.themeGoal - this.themeK) > 0.004 || Math.abs(this.shift[0] - this.sh[0]) > 0.002 || this.pings.length > 0 || this.lines.busy || this.arcs.busy(t);
  }
  private render(F: Frame, cloud: WebGLTexture | null): void {
    const gl = this.gl, r = this.r; r.beginHdr([0, 0, 0]); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); this.surface.draw(F, cloud, { sel: this.selCountry ?? (F.theme < 0.5 ? this.home : null), hover: this.hoverRange, oevk: this.oevk, dim: this.dim });
    gl.disable(gl.CULL_FACE); gl.depthMask(false); this.sky.drawAir(F); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.lines.draw(F, this.oevk && F.theme > 0.02); this.sky.drawClouds(F, this.surface.sea, cloud); this.markers.drawLamps(F, cloud, this.light.nightIn(this.view.lon, this.view.lat, this.view.dist), this.surface.lampPhoto); for (const p of this.pings) if (Number.isNaN(p.born)) p.born = F.t; this.pings = this.pings.filter((p) => F.t - p.born < PING && !calm()); this.markers.draw(F, this.pings); this.columns.draw(F, [0.72, 0.4, 0.08]); this.arcs.draw(F);
    gl.disable(gl.BLEND); gl.depthMask(true); r.resolve(); r.post({ eye: F.eye, to: [0, 0, 0], fov: this.fov }, { exp: 1, bloom: 0.55 * (1 - 0.8 * F.theme), vig: 0.12, near: 0.01, far: 5, t: F.t, grain: 0.008, tone: 0 });
  }
  private frameOf(t: number, tier: number): Frame {
    const alt = this.view.dist - 1, theme = this.themeK, c1 = (x: number): number => Math.max(0, Math.min(1, x)), photo = this.surface.photo, /* a felvétel egy képpontja kb. 20 km: közelebbről a térképstílus veszi át a helyét, mielőtt elmosódna */ map = photo ? 1 - (tier ? smooth(0.46, 1.25, alt) : smooth(0.55, 1.4, alt)) : 1 - smooth(0.13, 0.42, alt);
    return { vp: this.vp, ivp: this.ivp, eye: this.eye, sun: sph(this.light.lon, this.light.dec) as V3, t, w: this.w, h: this.h, tier, alt, px: this.h / 900, theme, night: this.nightK(), map, lamps: (1 - theme) * (0.95 + 0.75 * smooth(0.3, 1.4, alt)),
      cl: this.clouds && tier ? smooth(1.0, 2.0, alt) * Math.max(0, 1 - 1.15 * theme) : 0, drift: [1.75 - ((this.air * 0.00011) % 1), 1.67 - ((this.air * 0.00019) % 1)], wave: this.air,
      lod: Math.max(0, Math.min(7, Math.log2(((alt * 2 * Math.tan((this.fov * Math.PI) / 360)) / this.h) * (this.surface.width / 6.283)))), det: c1(photo ? (2.1 - alt) / 0.9 : (1.5 - alt) / 0.7) * (1 - 0.35 * map) * (1 - theme) };
  }
}
