/** A színpad: egyetlen WebGL-vászon, amelyen a földgömb, a bejárható termek, az arcképek és az élő adás váltakozik. */
import { type Camera, QUALITY, Renderer, type Scene } from '../render/pipeline.ts';
import { translate, type M4, mmul, rotY, type V3 } from '../render/math.ts';
import { Globe } from '../globe/globe.ts';
import { house, type House } from '../scenes/house.ts';
import { citySquare, headquarters, meetingRoom, office, pressRoom, type Room } from '../scenes/rooms.ts';
import { portraitSet } from '../scenes/portrait.ts';
import { Crowd, type CrowdSeat, type Human, lookRegion } from '../characters/human.ts';
import { Broadcast, Troupe } from '../tv/director.ts';
import { castOf, type Cast, type Program, type Gfx } from '../tv/rundown.ts';
import { partyWall, type PartyGfx, wall } from '../tv/gfx.ts';
import { overlay } from '../tv/overlay.ts';
import type { Studio } from '../scenes/studio.ts';
import type { Sound } from '../audio/sound.ts';
import type { World } from '../world/types.ts';
import { ROW } from '../world/data.ts';
import { WalkMap } from './walk.ts';
import { FrameClock, Governor, pixelRatio, readDevice, startTier } from './adapt.ts';
import { calm, still } from './motion.ts';
import { L } from '../i18n/ui.ts';

export type Place = 'globe' | 'parliament' | 'office' | 'meeting' | 'hq' | 'square' | 'press' | 'portrait' | 'tv';
export type Quality = 'auto' | 'low' | 'mid' | 'high' | 'ultra' | 'off';
export interface Tag { p: V3; name: string; sub: string; id?: string }
interface View { eye: V3; to: V3; fov: number; sway: V3; ap?: number }
interface Spot { p: V3; ry: number; mode: 'chair' | 'desk' | 'podium' | 'stand' }
type GoArg = { actors?: string[]; color?: string; speaker?: string; night?: boolean; title?: Gfx | PartyGfx; crowd?: number; cast?: Cast; reg?: ReturnType<typeof lookRegion> };
interface Set3 { key: string; place: Place; scene: Scene; views: View[]; people: { h: Human; spot: Spot; tag: Tag }[]; crowd: Crowd | null; house: House | null; walk: WalkMap; screen?: () => void }
const TIERS = ['low', 'mid', 'high'] as const;
const seatMat = (p: V3, ry: number): M4 => mmul(translate(p[0], p[1], p[2]), rotY(ry));
const wave = (t: number, k: number): number => Math.sin(t * 0.9 + k * 1.7) * 0.5 + Math.sin(t * 1.7 + k * 3.1) * 0.3 + Math.sin(t * 3.1 + k * 5.3) * 0.2;

/** 16:9-re tervezett beállítás keskenyebb ablakban: a vízszintes kivágás nagyjából megmarad */
const widen = (fov: number, a: number): number => (a > 1.6 ? fov : Math.min(76, (360 / Math.PI) * Math.atan(Math.tan((fov * Math.PI) / 360) * Math.min(1.5, 1.6 / a))));
export class Stage {
  readonly gl: HTMLCanvasElement; readonly ov: HTMLCanvasElement; r!: Renderer; globe!: Globe; troupe!: Troupe; snd: Sound; place: Place = 'globe'; tv: Broadcast | null = null; loading: { what: string; k: number } | null = null; failed = ''; onChange: () => void = () => {}; onPick: (x: number, y: number) => void = () => {}; onHover: (x: number, y: number, e: PointerEvent | null) => void = () => {}; onTag: (id: string) => void = () => {}; labels: ((x: CanvasRenderingContext2D, W: number, H: number, px: number) => void) | null = null;
  /** igaz, ha a színpadot valami teljesen eltakarja (síktérkép, teljes méretű panel): ilyenkor semmi sem rajzolódik; a main.ts köti be */
  hidden: () => boolean = () => false; /** a 3D-környezet elveszett, a visszaállítás folyamatban van */ lost = false; /** a környezet visszaállt, a földgömb új: a színezést és a jelöléseket újra rá kell tenni */ onRestore: () => void = () => {};
  private want: { place: Place; w: World | null; arg: GoArg } = { place: 'globe', w: null, arg: {} }; private gen = 0; private gov = new Governor({ tier: 1, top: 2, scale: 1 }); private clock = new FrameClock(); private began = 0; private skip = 0; private slow = 0; private was = false; private seen = false;
  quality: Quality = 'auto'; tier = 1; scale = 1; /** a képkockák átlagos távolsága (ms): csak kijelzésre; a minőséget a rajzolás mért ideje vezérli */ ema = 16; walking = false; time = 0; private x2: CanvasRenderingContext2D; private studio: Studio | null = null; private sets: Set3[] = []; cur: Set3 | null = null; private token = 0; private last = 0; private next = 0; private lastDrew = false; private still = 0; private cam: Camera = { eye: [0, 1.6, 4], to: [0, 1.2, 0], fov: 40 }; private free: { p: V3; yaw: number; pitch: number } | null = null; private vi = 0; private vt = 0; private keys = new Set<string>(); pad: [number, number] = [0, 0]; private W = 1; private H = 1; screenGfx: Gfx | PartyGfx = { k: 'title', title: 'Sajtótájékoztató' };
  constructor(host: HTMLElement, snd: Sound) { this.snd = snd; this.gl = document.createElement('canvas'); this.ov = document.createElement('canvas'); this.ov.className = 'ov'; host.prepend(this.gl, this.ov); this.x2 = this.ov.getContext('2d')!; this.input(); }
  /** WebGL indítása; hiba esetén a játék 3D nélkül is használható marad */
  async start(step: (s: string, k: number) => Promise<void>): Promise<void> {
    const gen = this.gen; this.gl.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.drowned(); }); this.gl.addEventListener('webglcontextrestored', () => void this.revive());
    try { this.r = new Renderer(this.gl); const s = startTier(readDevice(this.r.gl)); this.gov = new Governor(s); this.fit(this.quality); this.troupe = new Troupe(this.r); this.applyQ(); this.globe = new Globe(this.r); await this.globe.build(step); } catch (e) { if (gen === this.gen) this.failed = String((e as Error).message ?? e); }
  }
  /** A 3D-környezet elveszett (telefonon a háttérbe tett alkalmazásoktól a rendszer elveszi): minden erőforrás érvénytelen, a visszaállításig a rajzolás szünetel. */
  private drowned(): void {
    const gen = ++this.gen; this.token++; this.lost = true; this.seen = false; this.clock.drop(); this.loading = null; this.tv?.dispose(); this.troupe?.clear(); this.sets = []; this.cur = null; this.studio = null; this.walking = false; this.free = null;
    if (!document.hidden && this.quality === 'auto' && this.gov.tier > 0) { this.gov.tier--; this.adopt(); }
    this.failed = L('A böngésző leállította a 3D-megjelenítést; a visszaállítás folyamatban van. A játék közben is használható.', 'The browser stopped the 3D view; it is being restored. The game can be used in the meantime.'); this.clear(); this.onChange();
    setTimeout(() => { if (gen === this.gen && this.lost && !this.reviving) { this.failed = L('A böngésző leállította a 3D-megjelenítést. Az oldal újratöltése visszaállítja; a mentések megmaradnak.', 'The browser stopped the 3D view. Reloading the page restores it; your saves are kept.'); this.onChange(); } }, 15000);
  }
  private reviving = false;
  /** Visszaállítás: új megjelenítő, új földgömb a régi nézettel, majd az a helyszín, ahol a játékos éppen van. */
  private async revive(): Promise<void> {
    const gen = this.gen, old = this.globe, tv = this.tv; this.reviving = true;
    try {
      this.r = new Renderer(this.gl); this.troupe = new Troupe(this.r); this.applyQ(); const G = new Globe(this.r);
      if (old) G.adopt(old); await G.build(); if (gen !== this.gen) return; this.globe = G;
    } catch (e) { if (gen === this.gen) { this.failed = String((e as Error).message ?? e); this.reviving = false; this.onChange(); } return; }
    const v = this.vi, q = this.want; this.reviving = false; this.lost = false; this.failed = ''; this.scrKey = null; this.resize(); this.onRestore(); this.warm();
    if (tv && this.tv === tv && this.place === 'tv' && this.tvWorld) await this.reair(tv, this.tvWorld); else { this.tv = null; await this.go(q.place === 'tv' ? 'globe' : q.place, q.w, q.arg); if (v && this.cur) this.setView(v); } this.onChange();
  }
  /** a megszakadt adás ugyanattól a mondattól folytatódik */
  private async reair(a: Broadcast, w: World): Promise<void> {
    const at = a.idx, log = a.log, B = await this.broadcast(w, a.prog); if (!B) return; B.onLine = a.onLine; B.speed = a.speed; B.log = log;
    if (a.night) { B.night = a.night; B.prog = a.prog; B.nt = a.nt; B.idx = Math.max(-1, at); if (at >= 0) B.next(); } else if (a.done) { B.idx = at; B.done = true; } else if (at >= 0) { log.pop(); B.jump(at); } if (a.paused) B.setPaused(true);
  }
  /** Üresjáratban előkészíti, ami az első teremhez kell (programok, majd anyagminták); így az indulás gyors marad, és az első terem sem nyílik lassabban. */
  warm(): void {
    const r = this.r, idle = (f: () => void): void => { if (typeof requestIdleCallback === 'function') requestIdleCallback(f, { timeout: 250 }); else setTimeout(f, 60); };
    const next = (): void => { if (!r || r !== this.r || this.lost || this.failed) return; if (this.loading) { setTimeout(next, 500); return; } if (!r.warmStep()) idle(next); }; idle(next);
  }
  private tvWorld: World | null = null;
  /** a léptető állásának átvétele */
  private adopt(): void { this.tier = this.gov.tier; this.scale = this.gov.scale; this.applyQ(); this.resize(); }
  /** a fokozat és a felbontás a beállításból; önműködő módban a léptető állása */
  private fit(q: Quality): void { if (q === 'auto') { this.tier = this.gov.tier; this.scale = this.gov.scale; } else if (q !== 'off') { this.tier = q === 'low' ? 0 : q === 'mid' ? 1 : 2; this.scale = 1; } }
  /** Ha a 3D kikapcsolva indult, és most kapcsolják be, a megjelenítő itt indul el; az ígéret akkor teljesül, amikor a földgömb készen áll. */
  async setQuality(q: Quality): Promise<void> {
    this.quality = q; this.fit(q); this.applyQ(); this.resize(); if (q === 'off' || this.r || this.failed) return;
    await this.start(async (what, k) => { this.loading = { what, k }; this.onChange(); await this.pause(); }); this.loading = null; this.onRestore(); this.warm(); this.onChange();
  }
  private applyQ(): void { if (!this.r) return; this.r.q = { ...QUALITY[this.quality === 'ultra' ? 'ultra' : TIERS[this.tier]] }; }
  resize(): void { const w = Math.max(2, this.gl.clientWidth), k = Math.max(2, this.gl.clientHeight); const s = pixelRatio(w, k, devicePixelRatio, this.scale, this.r?.q ?? QUALITY.mid); this.W = w; this.H = k; const cw = Math.max(2, Math.round(w * s)), ch = Math.max(2, Math.round(k * s)), ow = Math.round(w * Math.min(2, devicePixelRatio || 1)), oh = Math.round(k * Math.min(2, devicePixelRatio || 1)); if (this.gl.width !== cw || this.gl.height !== ch) { this.gl.width = cw; this.gl.height = ch; } if (this.ov.width !== ow || this.ov.height !== oh) { this.ov.width = ow; this.ov.height = oh; } if (this.globe) this.globe.dirty = true; this.still = 0; }
  /** kattintásra, billentyűre vagy adatváltozásra újrarajzol */
  poke(): void { this.still = 0; if (this.globe) this.globe.dirty = true; }
  private pause = (): Promise<void> => new Promise((r) => setTimeout(r, 0));
  private async step(tok: number, what: string, k: number): Promise<boolean> { if (tok !== this.token) return false; this.loading = { what, k }; this.onChange(); await this.pause(); await this.pause(); return tok === this.token; }

  async go(place: Place, w: World | null, arg: GoArg = {}): Promise<void> {
    this.want = { place, w, arg }; if (this.lost) { if (this.tv && place !== 'tv') { this.tv.dispose(); this.tv = null; } this.place = place; if (arg.title) this.screenGfx = arg.title; return; } if (!this.r || this.failed) return; const tok = ++this.token; if (this.tv && place !== 'tv') { this.tv.dispose(); this.tv = null; this.snd.ambience(''); } if (arg.title) this.screenGfx = arg.title; this.place = place; this.free = null; this.vi = 0; this.vt = 0; this.still = 0; this.hoverTag = null;
    if (place === 'globe') { this.cur = null; this.loading = null; this.globe.dirty = true; this.snd.ambience(''); this.onChange(); return; } if (arg.cast) { await this.preview(tok, arg.cast, arg.reg ?? 'eu'); return; } if (!w) return;
    const n = w.nation, key = `${place}|${w.id}|${place === 'parliament' ? n.elections.length + '/' + n.parties.length : place === 'portrait' ? arg.actors?.[0] : place === 'office' || place === 'press' ? (arg.actors ?? []).join() : place === 'meeting' ? n.government?.no + '/' + (arg.actors ?? []).join() : (arg.color ?? '') + (arg.night ? 'n' : '') + (arg.speaker ?? '')}`, hit = this.sets.find((s) => s.key === key);
    if (hit && hit.people.some((p) => !p.h.meshes.length)) { this.sets = this.sets.filter((s) => s !== hit); this.drop(hit); } else if (hit) { this.sets = [...this.sets.filter((s) => s !== hit), hit]; this.cur = hit; this.attach(hit); this.loading = null; this.sound(place); this.onChange(); return; }
    this.cur = null; this.r.warm(); if (!(await this.step(tok, 'Terem felépítése', 0.1))) return; while (this.sets.length > 2) this.drop(this.sets.shift()!);
    const walkBuf: Parameters<NonNullable<Renderer['probe']>>[] = []; this.r.probe = (...a) => walkBuf.push(a); let set: Set3; try { set = this.build(place, key, w, arg); } finally { this.r.probe = null; } for (const a of walkBuf) set.walk.add(...a);
    const ids = (arg.actors ?? []).map((i) => n.actors[i]).filter(Boolean), reg = lookRegion(ROW.get(w.focus)?.cont ?? 'Europe', ROW.get(w.focus)?.sub ?? ''), spots = this.spots(set, place), hs: Human[] = [];
    for (let i = 0; i < Math.min(ids.length, spots.length); i++) { if (!(await this.step(tok, ids[i].name, 0.25 + (0.6 * i) / ids.length))) { this.drop(set); return; } const c: Cast = castOf(w, ids[i]), h = this.troupe.get(c, reg, hs), q = spots[i]; hs.push(h); set.people.push({ h, spot: q, tag: { p: [q.p[0], q.p[1] + (q.mode === 'chair' || q.mode === 'desk' ? 1.5 : 1.95) * h.pose.scale, q.p[2]], name: c.name, sub: c.role, id: ids[i].id } }); set.walk.person(q.p[0], q.p[2]); }
    if (!(await this.step(tok, 'Világítás', 0.92))) { this.drop(set); return; } this.sets.push(set); this.cur = set; this.attach(set); this.loading = null; this.sound(place); this.onChange();
  }
  /** karakterkészítő: arckép játszma nélkül */
  private async preview(tok: number, c: Cast, reg: ReturnType<typeof lookRegion>): Promise<void> {
    let s = this.sets.find((x) => x.key === 'preview'); if (!s) { if (!(await this.step(tok, 'Műterem', 0.2))) return; const sc = portraitSet(this.r); s = { key: 'preview', place: 'portrait', scene: sc, views: [{ eye: [0.3, 1.56, 1.75], to: [0, 1.44, 0], fov: 29, sway: [-0.5, 0.02, 0], ap: 0.01 }], people: [], crowd: null, house: null, walk: new WalkMap(sc.env.min, sc.env.max) }; this.sets.push(s); }
    if (!this.troupe.has(c, reg) && !(await this.step(tok, c.name || 'Karakter', 0.6))) return; const h = this.troupe.get(c, reg), mine = s.people.flatMap((p) => p.h.meshes); s.scene.meshes = s.scene.meshes.filter((m) => !mine.includes(m)); s.people = [{ h, spot: { p: [0, 0, 0], ry: 0.12, mode: 'stand' }, tag: { p: [0, 2, 0], name: c.name, sub: '' } }]; this.cur = s; this.attach(s); this.loading = null; this.onChange();
  }
  private sound(p: Place): void { this.snd.ambience(p === 'parliament' || p === 'press' ? 'hall' : p === 'square' ? 'crowd' : p === 'hq' ? 'crowd' : ''); }
  private attach(s: Set3): void { const mine = s.people.flatMap((p) => p.h.meshes); for (const o of this.sets) if (o !== s) o.scene.meshes = o.scene.meshes.filter((m) => !mine.includes(m)); s.scene.meshes = [...s.scene.meshes.filter((m) => !mine.includes(m)), ...mine]; s.people = s.people.filter((p) => p.h.meshes.length); for (const p of s.people) { const P = p.h.pose; P.root = [...p.spot.p]; P.ry = p.spot.ry; P.sit = p.spot.mode === 'chair' || p.spot.mode === 'desk' ? 1 : 0; P.lean = 0; P.twist = 0; P.head = [0, 0, 0]; P.handL = P.handR = null; p.h.on = true; p.h.face.fill(0); } s.scene.shadowDirty = true; this.still = 0; this.skip = 3; }
  private drop(s: Set3): void { const own = this.troupe.owns(); s.scene.meshes = s.scene.meshes.filter((m) => !own.has(m)); s.people = []; this.r.dispose(s.scene); }
  /** ország- vagy játszmaváltáskor minden felépített terem felszabadul */
  reset(): void { this.want = { place: 'globe', w: null, arg: {} }; this.tvWorld = null; this.token++; if (this.tv) { this.tv.dispose(); this.tv = null; } for (const s of this.sets) this.drop(s); this.sets = []; this.cur = null; this.troupe?.clear(); }
  private build(place: Place, key: string, w: World, arg: { color?: string; night?: boolean; crowd?: number }): Set3 {
    const r = this.r, n = w.nation, reg = lookRegion(ROW.get(w.focus)?.cont ?? 'Europe', ROW.get(w.focus)?.sub ?? ''), col = arg.color ?? '#b5432f', mk = (scene: Scene, views: View[], o: Partial<Set3> = {}): Set3 => ({ key, place, scene, views, people: [], crowd: null, house: null, walk: new WalkMap(scene.env.min, scene.env.max), ...o });
    const fill = (h: Room, clip: number, max = 999): Crowd => { const c = new Crowd(r, h.seats.slice(0, max).map((q, i) => ({ m: q.m, sex: (i * 7 % 3 ? 0 : 1) as 0 | 1, seed: i * 13 + 5, accent: i % 3 ? col : '#59544d' })), reg); c.clip.fill(clip); h.meshes.push(...c.meshes); return c; };
    if (place === 'parliament') { const H = house(r, n), s = H.scene, R = s.R; H.react(null); const rows = s.layout.rows, floor = (x: number, z: number): number => { const q = Math.hypot(x, z); let y = 0; if (z > -2) for (const k of rows) if (q > k.r - 0.6) y = k.y; return y; }; return mk(s, [{ eye: [-R * 0.34, 5.2, R * 0.74], to: [0, 1.7, -4], fov: 42, sway: [R * 0.12, -0.2, -0.3] }, { eye: [2.6, 2.4, -5.2], to: [-1, 1.1, 7], fov: 46, sway: [-1.2, 0.2, 0.2] }, { eye: [0, 3.1, -7.4], to: [0, 1.2, 8], fov: 52, sway: [0.6, 0.1, 0] }], { house: H, crowd: H.crowd, walk: new WalkMap(s.env.min, s.env.max, floor), screen: () => H.board(this.screenGfx as Gfx, 9) }); }
    if (place === 'portrait') return mk(portraitSet(r), [{ eye: [0.26, 1.56, 1.62], to: [0, 1.46, 0], fov: 27, sway: [-0.4, 0.02, 0], ap: 0.012 }]);
    if (place === 'office') { const h = office(r, w.focus), z = h.spots[0].p[2]; return mk(h, [{ eye: [0.15, 1.34, z + 0.05], to: [0, 1.02, 2.2], fov: 48, sway: [-0.16, 0.02, 0.05] }, { eye: [3.0, 1.7, 3.0], to: [-0.4, 0.95, -1.2], fov: 46, sway: [-0.6, 0.05, 0.2] }]); }
    if (place === 'meeting') { const h = meetingRoom(r, w.focus), rest = h.spots.slice(4), g = n.government, cs: CrowdSeat[] = rest.slice(0, Math.max(0, (g?.ministers.length ?? 6) - 3)).map((q, i) => ({ m: seatMat(q.p, q.ry), sex: (i % 3 ? 0 : 1) as 0 | 1, seed: i * 31 + 7, accent: n.parties.find((p) => p.id === g?.ministers[(i + 4) % Math.max(1, g.ministers.length)]?.party)?.color ?? '#59544d' })), c = new Crowd(r, cs, reg); c.clip.forEach((_, i) => { c.clip[i] = i % 3 === 0 ? 1 : 0; }); h.meshes.push(...c.meshes); return mk(h, [{ eye: [-2.9, 1.75, 3.3], to: [0.4, 0.95, -0.6], fov: 44, sway: [0.7, -0.05, 0] }, { eye: [2.8, 2.1, -2.7], to: [-0.3, 0.9, 0.5], fov: 48, sway: [-0.5, 0, 0.2] }], { crowd: c }); }
    if (place === 'hq') { const h = headquarters(r, col), c = fill(h, 0, arg.crowd); return mk(h, [{ eye: [-3.2, 2.3, 5.6], to: [0, 1.7, -3.4], fov: 42, sway: [1.4, 0.1, -0.3] }, { eye: [1.2, 2.2, -4.3], to: [-0.6, 1.2, 3], fov: 50, sway: [-0.8, 0, 0] }], { crowd: c, screen: () => this.paint(h) }); }
    if (place === 'square') { const h = citySquare(r, col, !!arg.night), c = fill(h, 3, arg.crowd); return mk(h, [{ eye: [6, 2.6, 5], to: [0, 2, -4], fov: 34, sway: [-2.4, 0.4, -0.4] }, { eye: [2.2, 3.4, h.spots[0].p[2] - 0.8], to: [-1.5, 1.4, 6], fov: 48, sway: [-1, 0, 0] }], { crowd: c, screen: () => this.paint(h) }); }
    const h = pressRoom(r, w.focus), c = fill(h, 1); return mk(h, [{ eye: [-1.7, 2.1, 4.4], to: [0, 1.35, h.spots[0].p[2]], fov: 38, sway: [0.8, 0, -0.3] }, { eye: [2.3, 2.15, -1.6], to: [-0.4, 0.95, 4], fov: 46, sway: [-0.4, 0.1, 0] }], { crowd: c, screen: () => this.paint(h) });
  }
  private paint(h: Room): void { if (!h.screen) return; const c = h.screen.c, g = this.screenGfx; if (g?.k === 'party') partyWall(h.screen.x, c.width, c.height, g); else wall(h.screen.x, c.width, c.height, g as Gfx | null, 9, -1); h.screen.push(); }
  private spots(s: Set3, p: Place): Spot[] { const h = s.scene as Room; if (p === 'portrait') return [{ p: [0, 0, 0], ry: 0.12, mode: 'stand' }]; if (p === 'office') return [h.spots[1], h.spots[2]].map((q) => ({ p: q.p, ry: q.ry, mode: 'chair' as const })); if (p === 'meeting') return h.spots.slice(0, 4).map((q) => ({ p: q.p, ry: q.ry, mode: 'desk' as const })); if (p === 'parliament') return []; return h.spots.map((q, i) => ({ p: q.p, ry: q.ry, mode: i ? 'stand' as const : 'podium' as const })); }
  setView(i: number): void { if (!this.cur) return; this.vi = (i + this.cur.views.length) % this.cur.views.length; this.vt = 0; this.free = null; this.walking = false; this.still = 0; this.onChange(); }
  get view(): number { return this.vi; } get views(): number { return this.cur?.views.length ?? 0; }
  react(f: ((k: number) => number) | null): void { this.cur?.house?.react(f); this.still = 0; }
  crowdClip(k: number): void { this.cur?.crowd?.clip.fill(k); this.still = 0; }

  async broadcast(w: World, prog: Program): Promise<Broadcast | null> {
    if (!this.r || this.failed) return null; const tok = ++this.token, r = this.r; this.r.warm(); this.tv?.dispose(); this.place = 'tv'; this.want = { place: 'tv', w, arg: {} }; this.tvWorld = w; this.skip = 3; this.cur = null; const B = (this.tv = new Broadcast(this.r, this.snd, w, prog, { troupe: this.troupe, studio: this.studio })); for (const s of this.sets.splice(0)) this.drop(s);
    const st = await B.prepare(async (d, n, what) => { this.loading = { what, k: d / Math.max(1, n) }; this.onChange(); await this.pause(); await this.pause(); }); if (st && r === this.r) this.studio = st; if (tok !== this.token) { B.dispose(); if (this.tv === B) this.tv = null; return null; } this.loading = null; this.onChange(); return B;
  }

  // ---------- képkocka ----------
  /** A képkocka eleje, a szimuláció előtt: az előző rajzolás mért ideje itt jut a minőség léptetőjéhez. */
  begin(): void { this.began = performance.now(); if (!this.clock.open || !this.r || this.lost) return; const ms = this.clock.poll(this.r.gl, this.began); if (ms !== null && this.quality === 'auto' && this.gov.sample(ms)) this.adopt(); }
  frame(now: number, dt: number, visible: boolean): void {
    const t0 = performance.now(); if (this.clock.open) this.clock.other(t0 - this.began);
    if (!this.r || this.failed || !visible || this.quality === 'off' || this.hidden()) { if (this.tv?.ready && this.quality === 'off') this.tv.update(Math.min(0.2, dt)); this.lastDrew = false; this.seen = false; return; }
    if (!this.seen) { this.seen = true; this.poke(); } if (this.lastDrew) { const d = now - this.last; this.ema += (Math.min(4000, d) - this.ema) * (d > 400 ? 0.7 : 0.08); } this.last = now; this.time += dt; if (this.W !== this.gl.clientWidth || this.H !== this.gl.clientHeight) this.resize();
    if (this.tv?.ready && this.place === 'tv') { let q = Math.min(1, dt); while (q > 0) { this.tv.update(Math.min(0.1, q)); q -= 0.1; } }
    if (now < this.next) { this.lastDrew = false; return; } const t1 = performance.now(); let drew = false; this.r.resize(this.gl.width, this.gl.height);
    if (this.place === 'globe') { if (this.globe.dirty || this.globe.moving || (this.globe.spin && !calm()) || this.globe.pings.length || this.still < 3) { const n = this.r.shown, mv = this.globe.draw(this.time, Math.min(0.25, dt)); this.still = mv ? 0 : this.still + 1; if (mv) this.globe.dirty = true; if (this.r.shown !== n) { this.over(); drew = true; } /* a díszítő mozgás ütemezése ki is hagyhat képet */ } }
    else if (this.place === 'tv') { const B = this.tv; if (B?.ready) { const c = this.tvCam(B); if (this.tvDue(B)) { /* a teljes képernyős grafika eltakarja a stúdiót: alatta nincs mit rajzolni; a földgömbös betétet a műsor maga rajzolja */ if (!this.opaque(B)) { if (!B.film(this.globe, this.time, dt)) this.r.render(B.scene, c, B.time); drew = true; } this.overTv(B); } } else this.clear(); }
    else if (this.cur) { if (this.awake()) { this.room(this.cur, Math.min(0.1, dt)); this.still++; drew = true; } } else this.clear();
    if (drew) this.charge(performance.now() - t1); this.lastDrew = drew && !this.next;
  }
  /** A kirajzolt kép költsége. Egy lassú kép még lehet egyszeri munka (fénybeállítás, fordítás), ezért csak az ismétlődő lassúság ritkítja a rajzolást és csökkenti a minőséget. */
  private charge(ms: number): void {
    this.slow = ms > 90 ? this.slow + 1 : 0; this.next = this.slow ? performance.now() + (this.slow > 1 ? Math.min(2600, ms * 2.2) : 250) : 0; /* az első lassú kép után is jusson idő a felületnek */
    if (this.slow > 2 && this.quality === 'auto' && this.gov.floor()) this.adopt(); if (this.skip > 0) this.skip--; else if (!this.next && this.quality === 'auto') this.clock.submit(this.r.gl, ms);
  }
  /** Kell-e új kép a teremből: teljes mozgásnál mindig, csökkentett mozgásnál csak változás után. */
  private awake(): boolean { const c = calm(); if (c !== this.was) { this.was = c; this.still = 0; } if (!c || this.walking || (!!this.cur?.screen && this.scrKey !== this.screenGfx) || this.still < 5) return true; return this.keys.size > 0 && !!this.free; }
  private tvLast: Camera | null = null; private tvHeld: Camera | null = null; private cuts = 0; private tvKey = ''; private tvG: Gfx | null = null; private tvAt = 0;
  /** Az adás kamerája: csökkentett mozgásnál a vágásnál felvett állásban marad, nem úszik. */
  private tvCam(B: Broadcast): Camera {
    const c = B.cam, l = this.tvLast, far = (a: V3, b: V3): boolean => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > 0.35, cut = !l || !this.tvHeld || l.fov !== c.fov || far(l.eye, c.eye) || far(l.to, c.to); this.tvLast = { ...c }; if (cut) { this.tvHeld = { ...c }; this.cuts++; }
    return calm() ? this.tvHeld! : c;
  }
  /** Kikapcsolt mozgásnál az adás képe csak állapotváltáskor (mondat, grafika, vágás) készül újra, a grafika azonnal a végállapotában; egy másodperc múlva még egyszer, hogy a videofal is a kész képet mutassa. */
  private tvDue(B: Broadcast): boolean {
    if (!still()) return true; if (B.g !== this.tvG) { this.tvG = B.g; B.gT = Math.max(B.gT, 3); this.tvAt = this.time; }
    const k = `${B.idx}|${B.full}|${B.geo ?? ''}|${!!B.geo && B.lineT > 3.5}|${this.cuts}|${this.time - this.tvAt > 1}`; if (k !== this.tvKey) { if (!k.endsWith('true') || this.tvKey.endsWith('true')) this.tvAt = this.time; this.tvKey = k; this.still = 0; } return this.still++ < 3;
  }
  private opaque(B: Broadcast): boolean { return B.full && !B.geo && !!B.g && B.gT >= 0.35; }
  private clear(): void { this.x2.clearRect(0, 0, this.ov.width, this.ov.height); }
  private room(s: Set3, dt: number): void {
    const t = calm() ? 0 : this.time, v = s.views[this.vi]; if (!calm()) this.vt += dt; const u = 0.5 - 0.5 * Math.cos(Math.min(1, this.vt / 26) * Math.PI);
    if (this.free) { const f = this.free, k = this.keys, sp = (k.has('shift') ? 3.2 : 1.7) * dt, fw = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0) - this.pad[1], rt = (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0) + this.pad[0]; f.yaw += ((k.has('arrowleft') ? 1 : 0) - (k.has('arrowright') ? 1 : 0)) * dt * 1.5; if ((fw || rt) && this.walking) { const [x, z] = s.walk.move([f.p[0], f.p[2]], (Math.sin(f.yaw) * fw - Math.cos(f.yaw) * rt) * sp, (Math.cos(f.yaw) * fw + Math.sin(f.yaw) * rt) * sp); f.p[0] = x; f.p[2] = z; } if (this.walking) f.p[1] += (s.walk.floor(f.p[0], f.p[2]) + 1.65 - f.p[1]) * Math.min(1, dt * 6); const c = Math.cos(f.pitch); this.cam = { eye: [...f.p], to: [f.p[0] + Math.sin(f.yaw) * c, f.p[1] + Math.sin(f.pitch), f.p[2] + Math.cos(f.yaw) * c], fov: this.walking ? 58 : v.fov }; }
    else this.cam = { eye: [v.eye[0] + v.sway[0] * u, v.eye[1] + v.sway[1] * u, v.eye[2] + v.sway[2] * u], to: [...v.to], fov: v.fov, aperture: v.ap, focus: v.ap ? Math.hypot(v.eye[0] - v.to[0], v.eye[1] - v.to[1], v.eye[2] - v.to[2]) : undefined }; if (s.place !== 'portrait') this.cam.fov = widen(this.cam.fov, this.W / this.H);
    s.people.forEach((q, i) => { const P = q.h.pose, h = q.h, n1 = wave(t * 0.8, i + 1), n2 = wave(t * 0.6, i + 8), H: V3 = [q.spot.p[0], q.spot.p[1] + (P.sit ? 1.22 : 1.6) * P.scale, q.spot.p[2]], T: V3 = s.place === 'square' || s.place === 'hq' || s.place === 'press' ? [Math.sin(t * 0.3 + i) * 3, 1.4, 5] : s.place === 'meeting' && Math.sin(t * 0.21 + i * 2) > 0 ? [0, 1.1, 0] : this.cam.eye; let a = Math.atan2(T[0] - H[0], T[2] - H[2]) - q.spot.ry; a = Math.max(-1.1, Math.min(1.1, Math.atan2(Math.sin(a), Math.cos(a)))); P.twist = a * 0.22; P.neck = [0, a * 0.2, 0]; P.head = [-Math.atan2(T[1] - H[1], 3) * 0.4 + 0.025 * n1, a * 0.42 + 0.03 * n2, 0.02 * n1]; h.gaze = T; h.face[6] = 0.12 + 0.12 * Math.max(0, n2); P.breath = Math.sin(t * 1.5 + i);
      if (q.spot.mode === 'chair') { P.handL = [-0.2, 0.64, 0.3]; P.handR = [0.17, 0.65, 0.32]; P.palmL = P.palmR = [0, -1, 0.1]; P.lean = -0.08; } else if (q.spot.mode === 'desk') { P.handL = [-0.17, 0.79, 0.4]; P.handR = [0.14, 0.79, 0.41]; P.palmL = P.palmR = [0, -1.2, 0]; P.lean = 0.05; } else if (q.spot.mode === 'podium') { const g = Math.max(0, wave(t * 0.7, 9)); P.handL = [-0.24, 1.09, 0.36]; P.handR = [0.24, 1.09 + 0.22 * g, 0.36 + 0.08 * g]; P.palmL = [0, -1.1, 0]; P.palmR = [-0.3 * g, -1 + g, 0.3 * g]; } h.update(t); });
    s.crowd?.update(t, this.cam, this.W / this.H); if (s.screen && this.scrKey !== this.screenGfx) { this.scrKey = this.screenGfx; s.screen(); } for (const q of s.people) for (const m of q.h.meshes) m.ball = [q.spot.p[0], q.spot.p[1] + 1, q.spot.p[2], 1.6]; /* a helyükön ülő vagy álló alakok: a képből kiesők kimaradnak */
    this.r.render(s.scene, this.cam, t); for (const q of s.people) for (const m of q.h.meshes) m.ball = null; this.clear(); if (s.place !== 'portrait') this.tags(s);
  }
  private scrKey: Gfx | PartyGfx | null = null; private hoverTag: string | null = null; private tagBox: { x: number; y: number; w: number; h: number; id: string }[] = [];
  private tags(s: Set3): void { const x = this.x2; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; const k = this.ov.width / this.W, m = this.r.vp; this.tagBox = []; for (const { tag: g } of s.people) { const w = m[3] * g.p[0] + m[7] * g.p[1] + m[11] * g.p[2] + m[15]; if (w <= 0.3) continue; const X = ((m[0] * g.p[0] + m[4] * g.p[1] + m[8] * g.p[2] + m[12]) / w * 0.5 + 0.5) * this.ov.width, Y = (0.5 - (m[1] * g.p[0] + m[5] * g.p[1] + m[9] * g.p[2] + m[13]) / w * 0.5) * this.ov.height; if (X < 0 || Y < 0 || X > this.ov.width || Y > this.ov.height) continue; x.font = `640 ${13 * k}px Archivo, sans-serif`; const a = x.measureText(g.name).width; x.font = `440 ${11.5 * k}px Archivo, sans-serif`; const b = x.measureText(g.sub).width, W = Math.max(a, b) + 16 * k, H = 36 * k, side = s.place === 'square' || s.place === 'hq' || s.place === 'press', x0 = Math.max(4 * k, Math.min(this.ov.width - W - 4 * k, side ? X + 24 * k : X - W / 2)), yy = side ? Y - 6 * k : Y - H; let y0 = yy; for (let q = 0; q < 6; q++) { const o = this.tagBox.find((b) => x0 / k < b.x + b.w + 3 && x0 / k + W / k + 3 > b.x && y0 / k < b.y + b.h + 3 && y0 / k + H / k + 3 > b.y); if (!o) break; y0 = (o.y - 3) * k - H; } x.fillStyle = this.hoverTag === g.id ? '#f1ece1' : 'rgba(20,20,21,.8)'; x.beginPath(); x.roundRect(x0, y0, W, H, 3 * k); x.fill(); x.fillStyle = this.hoverTag === g.id ? '#171717' : '#f1ece1'; x.font = `640 ${13 * k}px Archivo, sans-serif`; x.fillText(g.name, x0 + 8 * k, y0 + 15 * k); x.globalAlpha = 0.75; x.font = `440 ${11.5 * k}px Archivo, sans-serif`; x.fillText(g.sub, x0 + 8 * k, y0 + 29 * k); x.globalAlpha = 1; if (g.id) this.tagBox.push({ x: x0 / k, y: y0 / k, w: W / k, h: H / k, id: g.id }); } }
  private over(): void { this.clear(); this.labels?.(this.x2, this.ov.width, this.ov.height, this.ov.width / this.W); }
  private overTv(B: Broadcast): void { this.clear(); overlay(this.x2, this.ov.width, this.ov.height, this.ov.width / Math.max(1, this.W), B); }

  // ---------- bemenet ----------
  private input(): void {
    const c = this.gl, P = new Map<number, [number, number]>(); let moved = 0, pinch = 0, grab: [number, number] | null = null, tapT = 0; const at = (e: PointerEvent | WheelEvent): [number, number] => { const b = c.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    c.addEventListener('pointerdown', (e) => { c.setPointerCapture(e.pointerId); P.set(e.pointerId, at(e)); moved = 0; pinch = 0; if (this.place === 'globe' && this.globe) { const [x, y] = at(e); grab = this.globe.unproject(x / this.W, y / this.H); this.globe.goal = { ...this.globe.view }; this.globe.spin = 0; } });
    c.addEventListener('pointermove', (e) => {
      const p = P.get(e.pointerId), q = at(e); if (!p) { if (this.place === 'globe') this.onHover(q[0] / this.W, q[1] / this.H, e); else { const h = this.tagBox.find((b) => q[0] >= b.x && q[0] <= b.x + b.w && q[1] >= b.y && q[1] <= b.y + b.h)?.id ?? null; c.style.cursor = h ? 'pointer' : this.cur ? 'grab' : ''; if (h !== this.hoverTag) this.still = 0; this.hoverTag = h; } return; } const dx = q[0] - p[0], dy = q[1] - p[1]; moved += Math.abs(dx) + Math.abs(dy); P.set(e.pointerId, q);
      if (P.size === 2) { const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch && this.place === 'globe') this.zoom(pinch / d); pinch = d; if (this.place !== 'globe') this.look(dx, dy); return; } if (P.size > 2) return;
      if (this.place === 'globe' && this.globe) { const G = this.globe, now = grab ? G.unproject(q[0] / this.W, q[1] / this.H) : null; if (grab && now) { let d = grab[0] - now[0]; d = ((d + 540) % 360) - 180; const cap = 40 * (G.view.dist - 1) + 1; G.view.lon += Math.max(-cap, Math.min(cap, d)); G.view.lat = Math.max(-84, Math.min(84, G.view.lat + Math.max(-cap, Math.min(cap, grab[1] - now[1])))); } else { const k = (G.view.dist - 1) * 28 / this.H; G.view.lon -= dx * k; G.view.lat = Math.max(-84, Math.min(84, G.view.lat + dy * k)); } G.goal = { ...G.view }; G.dirty = true; this.still = 0; } else this.look(dx, dy);
    });
    const end = (e: PointerEvent): void => { const was = P.size; P.delete(e.pointerId); pinch = 0; grab = null; if (e.type !== 'pointerup' || moved > 7 || was > 1) return; const q = at(e); if (this.place === 'globe') { const now = performance.now(); if (now - tapT < 320) this.zoom(0.45, q); tapT = now; this.onPick(q[0] / this.W, q[1] / this.H); } else { const h = this.tagBox.find((b) => q[0] >= b.x && q[0] <= b.x + b.w && q[1] >= b.y && q[1] <= b.y + b.h); if (h) this.onTag(h.id); } };
    c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end); c.addEventListener('pointerleave', () => { this.onHover(0, 0, null); if (this.hoverTag) this.still = 0; this.hoverTag = null; });
    c.addEventListener('wheel', (e) => { e.preventDefault(); if (this.place === 'globe') this.zoom(Math.exp(Math.max(-120, Math.min(120, e.deltaY)) * 0.0022), at(e)); else if (this.free && this.walking && this.cur) { const f = this.free, d = -Math.sign(e.deltaY) * 0.25, [x, z] = this.cur.walk.move([f.p[0], f.p[2]], Math.sin(f.yaw) * d, Math.cos(f.yaw) * d); f.p[0] = x; f.p[2] = z; } }, { passive: false });
    addEventListener('keydown', (e) => { if ((e.target as Element).closest?.('input,textarea,select')) return; const k = e.key.toLowerCase(); if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k) && this.cur && this.walking) { this.keys.add(k); if (k.startsWith('arrow')) e.preventDefault(); } }); addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase())); addEventListener('blur', () => this.keys.clear());
  }
  zoom(k: number, at?: [number, number]): void { const G = this.globe; if (!G) return; const d0 = G.goal.dist, d = 1 + Math.max(0.028, Math.min(4.2, (d0 - 1) * k)); if (at && k < 1) { const p = G.unproject(at[0] / this.W, at[1] / this.H); if (p) { const s = 1 - (d - 1) / (d0 - 1); let x = p[0] - G.goal.lon; x = ((x + 540) % 360) - 180; G.goal.lon += x * s; G.goal.lat += (p[1] - G.goal.lat) * s; } } G.goal.dist = d; G.spin = 0; G.dirty = true; this.still = 0; }
  private look(dx: number, dy: number): void { if (!this.cur) return; this.still = 0; if (!this.free) this.unlock(); const f = this.free!; f.yaw += dx * 0.0042; f.pitch = Math.max(-0.9, Math.min(0.9, f.pitch + dy * 0.0036)); }
  private unlock(): void { const c = this.cam, d: V3 = [c.to[0] - c.eye[0], c.to[1] - c.eye[1], c.to[2] - c.eye[2]]; this.free = { p: [...c.eye], yaw: Math.atan2(d[0], d[2]), pitch: Math.atan2(d[1], Math.hypot(d[0], d[2])) }; }
  walk(on: boolean): void { this.walking = on; this.still = 0; if (on && this.cur) { this.unlock(); const f = this.free!, p = this.cur.walk.nearest(f.p[0], f.p[2]); f.p = [p[0], f.p[1], p[1]]; f.pitch *= 0.4; } else this.free = null; this.onChange(); }
}
