/** Alkalmazásmag: idő, parancsok, mentés, képernyőváltás. A szimulációt csak a tick() és az exec() módosítja. */
import type { Command, World } from '../world/types.ts';
import type { LocalMap } from '../local/map.ts';
import { ensureLocal } from '../local/sim.ts';
import { tick, type Pause } from '../game/tick.ts';
import { exec } from '../game/commands.ts';
import { newGame, type NewGame } from '../game/newgame.ts';
import type { Outcome } from '../game/player.ts';
import { usLoad } from '../usa/index.ts';
import type { UsCmd } from '../usa/index.ts';
import { Sound, type VoiceMode } from '../audio/sound.ts';
import { type Meta, prune, type SaveHead, Store, kv } from '../save/store.ts';
import { Stage, type Quality } from './stage.ts';
import { ymd } from '../core/calendar.ts';
import { ROW } from '../world/data.ts';
import { usPlay } from '../usa/util.ts';
import { personRef } from '../usa/view.ts';
import { usScreen } from '../ui/s-usa-nav.ts';
import type { Program } from '../tv/rundown.ts';
import { applyAll, type Installed, versionOf } from '../data/packages.ts';
import { setLang, type Lang } from '../i18n/ui.ts';
import { setMotion, type Motion } from './motion.ts';
import { noAir } from './on-air.ts';
import { AutoSave } from './autosave.ts';
import type { AiConfig } from '../ai/adapter.ts';
import type { TextSize } from '../ui/layout.ts';

export type ScreenId = 'start' | 'world' | 'country' | 'local' | 'office' | 'party' | 'house' | 'gov' | 'eco' | 'dipl' | 'people' | 'tv' | 'archive' | 'settings' | 'sandbox' | 'more' | 'elections' | 'society' | 'net' | 'ideo' | 'usa' | 'chronicle';
export interface Settings { lang: Lang; quality: Quality; volume: number; voice: VoiceMode; music: boolean; subs: boolean; pace: 'live' | 'turn'; stops: Record<'decision' | 'election' | 'government' | 'debate', boolean>; autosave: number; autoData: boolean; nightLen: number; ai: AiConfig; /** megjelenés: a rendszer beállítása szerint, sötét vagy világos */ theme: 'auto' | 'dark' | 'light'; /** széles, feliratos oldalmenü; null: a képernyő szélessége dönt */ navWide: boolean | null; /** mozgás a képernyőn (animációk, kameramozgás): a szimulációt nem érinti */ motion: Motion; /** szövegméret százalékban */ text: TextSize; /** 3D-s termek és alakok a képernyők mögött; kikapcsolva a térkép marad */ rooms: boolean; /** a 3D visszakapcsolásakor érvényes minőség */ q3: Quality; /** eseményjelek a világtérképen; null: a képernyő mérete dönt (telefonon alapból ki) */ mapEvents: boolean | null; /** a súlyos friss hír magától megjelenik a színpad hírsávjában */ strip: boolean }
const DEF: Settings = { lang: 'hu', quality: 'auto', volume: 0.7, voice: 'auto', music: true, subs: true, pace: 'live', stops: { decision: true, election: true, government: true, debate: true }, autosave: 3, autoData: true, nightLen: 150, ai: { kind: 'none', url: '', model: '', key: '', keep: false }, theme: 'auto', navWide: null, motion: 'auto', text: 100, rooms: true, q3: 'auto', mapEvents: null, strip: true };
/** nap/másodperc az öt sebességfokozatban; az utolsó annyi, amennyit a gép bír */
export const SPEEDS = [0, 0.8, 4, 15, 60, 4000];
export interface Msg { who: 'me' | 'ai'; text: string; acts?: { label: string; f: () => void }[] }
export class App {
  w: World | null = null; meta: Meta = { name: '', created: 0, shows: [], notes: [] }; screen: ScreenId = 'start'; speed = 0; lastSpeed = 2; settings: Settings; store = new Store(); snd = new Sound(); stage!: Stage; lmap: LocalMap | null = null; ui: Record<string, unknown> = {}; toasts: { id: number; text: string; ok: boolean }[] = []; panel: 'open' | 'closed' | 'full' = 'open'; saves: SaveHead[] = []; packs: Installed[] = []; paused: { why: Exclude<Pause, null>; day: number } | null = null; chat: Msg[] = []; boot: { what: string; k: number } | null = { what: 'Indulás', k: 0 }; busy = ''; target: { day: number; stop: boolean } | null = null; onScreen: () => void = () => {}; onTick: () => void = () => {}; draw: () => void = () => {};
  private acc = 0; private dirty = true; private lastDraw = 0; private lastT = 0; private tid = 1; private auto = new AutoSave(); private ran = false; private bgSave = ''; fps = 0; simRate = 0; private simAcc = 0; private simT = 0;
  constructor() { let s: Partial<Settings> = {}; try { s = JSON.parse(kv.get('gps.settings') ?? '{}'); } catch { /* sérült beállítás: alapértékek */ } this.settings = { ...DEF, ...s, stops: { ...DEF.stops, ...s.stops }, ai: { ...DEF.ai, ...s.ai } }; setLang(this.settings.lang); setMotion(this.settings.motion); this.snd.mode = this.settings.voice; this.snd.music = this.settings.music; this.snd.setVolume(this.settings.volume); try { this.packs = JSON.parse(kv.get('gps.data') ?? '[]'); applyAll(this.packs); } catch { this.packs = []; } }
  saveSettings(): void { const c = { ...this.settings, ai: { ...this.settings.ai, key: this.settings.ai.keep ? this.settings.ai.key : '' } }; kv.set('gps.settings', JSON.stringify(c)); this.applyTheme(); setLang(this.settings.lang); setMotion(this.settings.motion); this.snd.mode = this.settings.voice; this.snd.music = this.settings.music; this.snd.setVolume(this.settings.volume); this.redraw(); }
  /** A ténylegesen érvényes megjelenés. */
  get theme(): 'dark' | 'light' { const t = this.settings.theme; return t === 'auto' ? (typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : t; }
  applyTheme(): void { if (typeof document === 'undefined') return; const t = this.theme; document.documentElement.dataset.theme = t; document.querySelector('meta[name=theme-color]')?.setAttribute('content', t === 'light' ? '#f3f4f6' : '#0d1015'); this.lmap?.setTheme(t); this.redraw(); }
  setPacks(l: Installed[]): void { this.packs = l; applyAll(l); kv.set('gps.data', JSON.stringify(l)); this.redraw(); }
  // --- felületi állapot ---
  v<T>(k: string, d: T): T { return (this.ui[k] as T | undefined) ?? d; }
  set(k: string, v: unknown): void { this.ui[k] = v; this.redraw(); }
  redraw(): void { this.dirty = true; }
  toast(text: string, ok = true): void { if (!text) return; const id = this.tid++; this.toasts.push({ id, text, ok }); if (this.toasts.length > 3) this.toasts.shift(); setTimeout(() => { this.toasts = this.toasts.filter((t) => t.id !== id); this.redraw(); }, 3800 + text.length * 28); this.redraw(); }
  /** egy játékosi parancs: végrehajtás, visszajelzés */
  do(c: Command, quiet = false): Outcome { if (!this.w) return { ok: false, text: '' }; const r = exec(this.w, c); if (!quiet || !r.ok) this.toast(r.text, r.ok); this.onTick(); this.redraw(); return r; }
  /** A részletes amerikai modell parancsa: az amerikai képernyők egyetlen útja a motorhoz. Siker esetén `null`, elutasításkor a magyar ok, amely értesítésként is megjelenik. */
  us(c: UsCmd): string | null { if (!this.w) return 'Nincs futó játszma.'; const r = exec(this.w, { k: 'us', c }); if (!r.ok) this.toast(r.text, false); this.onTick(); this.redraw(); return r.ok ? null : r.text; }
  go(to: ScreenId, sub?: Record<string, unknown>): void { const s = usScreen(this.w, to); if (sub) Object.assign(this.ui, sub); const ch = s !== this.screen; this.screen = s; if (this.panel === 'closed' && ch) this.panel = 'open'; if (ch) { this.shrink(); this.onScreen(); } this.redraw(); }
  /** A választási központ telefonon a panelt teljes magasságúra nyitja (s-election.ts: openElection); a központ becsukása és a képernyőváltás ezt visszaveszi, mert teljes panel mögött a színpad nem fut. A játékos saját nagyítását nem érinti. */
  shrink(): void { if (!this.ui['el.full']) return; delete this.ui['el.full']; if (this.panel === 'full') this.panel = 'open'; }
  // --- idő ---
  setSpeed(s: number): void { if (!this.w) return; this.target = null; this.speed = s; if (s) { this.lastSpeed = s; this.paused = null; } this.redraw(); }
  toggle(): void { this.setSpeed(this.speed ? 0 : this.lastSpeed); }
  /** adott napig halad, közben a beállított eseményeknél megáll */
  runTo(day: number, stop = true): void { if (!this.w) return; this.target = { day, stop }; this.speed = 5; this.paused = null; this.redraw(); }
  week(): void { if (!this.w) return; const d = this.w.day, wd = (((d + 4) % 7) + 7) % 7; this.runTo(d + ((8 - wd) % 7 || 7)); }
  /** A következő megállásig, de legfeljebb 400 napig; amerikai játszmában legalább a következő szövetségi választásig. */
  nextEvent(): void { const w = this.w; if (w) this.runTo(Math.max(w.day + 400, usPlay(w) ? w.countries.USA.nextElection : 0)); }
  private sim(dt: number, now: number): void {
    const w = this.w; if (!w || !this.speed) return; const max = this.speed === 5, bud = max ? (this.stage?.quality === 'off' ? 60 : 26) : 14, t0 = performance.now(); this.acc = max ? 1e9 : Math.min(this.acc + dt * SPEEDS[this.speed], 40); let k = 0;
    while (this.acc >= 1 && performance.now() - t0 < bud) {
      const p = tick(w); k++; this.acc--; const stop = !!p && (this.settings.stops[p] || (p === 'decision' && !!w.player && !usPlay(w) /* az amerikai pálya kérdéseinek van alapértelmezett válasza: ott a megállás kikapcsolható */)) && (!this.target || this.target.stop) && !(w.mode === 'observer' && p !== 'election'); const why = this.auto.step(w.day, w.day - this.auto.day >= 30 && ymd(w.day).d === 1, p !== 'election' ? 0 : (usPlay(w) ? w.us?.el.hist.at(-1)?.k === 'pres' : ['parliament', 'president'].includes(w.nation.elections.at(-1)?.kind ?? '')) ? 2 : 1, this.settings.autosave, performance.now()); if (why) void this.autosave(why);
      if (stop) { this.speed = 0; this.target = null; this.acc = 0; this.paused = { why: p!, day: w.day }; this.onScreen(); break; } if (this.target && w.day >= this.target.day) { this.speed = 0; this.target = null; this.acc = 0; break; }
    }
    if (max) this.acc = 0; if (k) { this.simAcc += k; this.dirty = true; if (now - this.simT > 1000) { this.simRate = (this.simAcc * 1000) / (now - this.simT); this.simAcc = 0; this.simT = now; } }
  }
  frame = (now: number): void => {
    const dt = Math.min(0.5, (now - this.lastT) / 1000 || 0.016); this.lastT = now; this.stage?.begin(); this.sim(dt, now); if (this.ran && !this.speed) { const why = this.w ? this.auto.stop(this.settings.autosave, this.w.day) : ''; if (why) void this.autosave(why); } this.ran = this.speed > 0; if (this.dirty && now - this.lastDraw > (this.speed > 2 ? 260 : this.speed ? 180 : 0)) { this.dirty = false; this.lastDraw = now; if (this.speed) this.onTick(); this.draw(); }
    this.stage?.frame(now, dt, !document.hidden && this.panel !== 'full'); requestAnimationFrame(this.frame);
  };
  // --- játszma ---
  start(o: NewGame): void { const w = newGame(o); w.dataVersion = versionOf(this.packs); this.open(w, { name: this.nameOf(w), created: Date.now(), shows: [], notes: [] }); void this.autosave('kezdés'); }
  nameOf(w: World): string { const p = w.player && w.nation.actors[w.player.actor]; return `${ROW.get(w.focus)?.hu ?? w.focus}${p ? ` – ${p.name}` : w.mode === 'observer' ? ' – megfigyelő' : ''}`; }
  open(w: World, meta: Meta): void { const deep = !!w.us; usLoad(w); /* hibát dob, ha az amerikai játszma más adatcsomaggal készült */ if (deep && !w.us) this.toast('A mentés az amerikai adatcsomag másik változatával készült: az Egyesült Államokat innen az általános országmodell viszi tovább, a választási naptár változatlan.', false); this.stage?.reset(); ensureLocal(w); this.w = w; this.meta = meta; this.speed = 0; this.target = null; this.paused = null; this.acc = 0; this.chat = []; this.auto.open(w.day); this.ran = false; this.bgSave = ''; this.ui = {}; this.panel = 'open'; this.screen = 'start'; this.go(usPlay(w) ? 'usa' : w.player ? 'office' : 'country'); }
  leave(): void { if (this.w) void this.autosave('kilépés'); this.stage?.reset(); this.w = null; this.speed = 0; this.go('start'); }
  /** az oldal háttérbe kerül vagy bezárul: az aktuális állás mentése; az előző ilyen mentés helyére lép, hogy a gyakori váltogatás ne szorítsa ki a régebbieket */
  async leaving(): Promise<void> { const w = this.w; if (!w || !this.settings.autosave || (w.day === this.auto.day && performance.now() - this.auto.at < 1000)) return; const old = this.bgSave, id = (this.bgSave = `${w.id}-${w.day}`); await this.autosave('kilépés'); if (old && old !== id && this.saves.some((s) => s.id === old && s.reason === 'kilépés')) { await this.store.del(old).catch(() => {}); await this.refreshSaves(); } }
  async autosave(reason: string): Promise<void> { const w = this.w; if (!w || !this.settings.autosave) return; const t = performance.now(), p = this.save(`${this.meta.name}`, true, reason); this.auto.done(w.day, t); this.auto.cost = performance.now() - t; await p; const gone = prune(this.saves, w.id); for (const id of gone) await this.store.del(id).catch(() => {}); if (gone.length) await this.refreshSaves(); }
  async save(name: string, auto = false, reason = 'kézi'): Promise<boolean> { const w = this.w; if (!w) return false; try { const day = w.day, h = await this.store.put({ id: auto ? `${w.id}-${day}` : `k-${w.id}-${Date.now().toString(36)}`, branch: w.id, parent: w.parent, name, day, at: Date.now(), auto, country: w.focus, mode: w.mode, who: w.player ? w.nation.actors[w.player.actor]?.name ?? (w.us && w.player.us ? personRef(w.us, w.player.us.p).n : '') : '', reason, dataVersion: w.dataVersion }, w, this.meta); this.saves = [h, ...this.saves.filter((s) => s.id !== h.id)]; this.redraw(); if (!auto) this.toast(this.store.persistent ? 'Mentve.' : 'Mentve erre a munkamenetre. Itt a böngésző nem enged tartós tárolást; a kódot kimásolva megőrizheted.'); return true; } catch (e) { this.toast(`A mentés nem sikerült: ${(e as Error).message ?? e}`, false); return false; } }
  async refreshSaves(): Promise<void> { try { this.saves = await this.store.list(); } catch { this.saves = []; } this.redraw(); }
  async load(id: string): Promise<void> { this.busy = 'Betöltés'; this.redraw(); try { const { world, meta } = await this.store.get(id); this.open(world, meta); this.toast('Betöltve.'); } catch (e) { this.toast((e as Error).message, false); } this.busy = ''; this.redraw(); }
  /** új ág egy korábbi állapotból: az eredeti történet mentései érintetlenek */
  async branch(id: string | null, fresh: boolean, sandbox = false): Promise<void> { try { await this.fork(id, fresh, sandbox); } catch (e) { this.toast((e as Error).message, false); } }
  private async fork(id: string | null, fresh: boolean, sandbox: boolean): Promise<void> { const src = id ? await this.store.get(id) : { world: structuredClone(this.w!), meta: structuredClone(this.meta) }, w = src.world, old = w.id; w.parent = old; w.id = 'v' + Math.floor(Math.random() * 2 ** 40).toString(36); if (fresh) { w.seed += '~' + w.id; w.rng = {}; } if (sandbox) w.mode = 'sandbox'; this.open(w, { ...src.meta, name: `${src.meta.name.replace(/ \((homokozó-)?ág.*\)$/, '')} (${sandbox ? 'homokozó-ág' : 'ág'}, ${ymd(w.day).y})` }); await this.autosave('új ág'); this.toast(sandbox ? 'Homokozó-ág indult. Az eredeti játszma változatlan maradt.' : 'Új ág indult. Az eredeti játszma változatlan maradt.'); }
  // --- adás ---
  async air(p: Program): Promise<void> {
    const no = noAir(this.stage); if (no) { this.toast(no, false); return; }
    // teljes magasságú panelnél a színpad visszakapja a helyét
    if (this.panel === 'full') this.panel = 'open';
    if (!this.w) return; this.setSpeed(0); this.snd.unlock(); this.ui.tvq = p.title; this.go('tv'); const B = await this.stage.broadcast(this.w, p); if (!B) { this.toast(this.stage.failed || 'Az adás nem indult el.', false); return; } B.speed = 150 / this.settings.nightLen; B.onLine = () => this.redraw(); this.onScreen(); this.redraw();
  }
  /** a megnézett adás leirata bekerül a játszma archívumába */
  /** a korábbi adásokban elhangzott mondatok: a szerkesztő ezek ismeretében nem ismétli magát */
  aired(): string[] { const d = this.w?.day ?? 0; return this.meta.shows.filter((x) => x.day < d && (x.kind === 'news' || x.kind === 'breaking')).slice(-16).flatMap((x) => x.lines.map((l) => l.text)); }
  logAir(): void { const B = this.stage?.tv; if (!B || !this.w || !B.log.length || this.logged === B) return; this.logged = B; this.meta.shows.push({ id: B.prog.id || `${B.prog.kind}-${this.w.day}`, day: this.w.day, kind: B.prog.kind, title: B.prog.title, lines: B.log.slice() }); if (this.meta.shows.length > 240) this.meta.shows.splice(0, 40); }
  private logged: unknown = null;
  endAir(): void { if (!this.stage.tv || !this.w) return; this.logAir(); void this.stage.go('globe', this.w); this.onScreen(); this.redraw(); }
}
