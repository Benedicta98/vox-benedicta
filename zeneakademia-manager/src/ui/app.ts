/** Az alkalmazás állapota: világ, idő, képernyő, mentések. A szimulációt csak a tick és az exec belépési pontokon át módosítja. */
import { migrateProfiles } from '../sim/prof.ts';
import { acadYear } from '../sim/core.ts';
import { newWorld } from '../sim/newgame.ts';
import { exec, me, type Res, type Role } from '../sim/player.ts';
import { toSandbox } from '../sim/sandbox.ts';
import { pending, tick } from '../sim/tick.ts';
import { kv, prune, Store, type SaveBody, type SaveHead } from '../save/store.ts';
import type { Linked, LinkOpts } from '../link/gps.ts';
import type { Major } from '../sim/dims.ts';
import type { Command, Inst, MWorld, P } from '../sim/types.ts';

export type Screen = 'overview' | 'depts' | 'teachers' | 'students' | 'senate' | 'cur' | 'arts' | 'fin' | 'infra' | 'intl' | 'map' | 'archive' | 'career' | 'sandbox' | 'saves' | 'settings';
export interface Sheet { k: 'person' | 'dept' | 'method' | 'prop'; id: string }
export interface StartOpts { seed: string; year: number; focus: string; role: Role; name: string; sex: 0 | 1; major: Major; linked: boolean; scenario: string; sandbox: boolean }
/** Az összekapcsolt mód belépési pontjai; az önálló változatban nincs (null), és a GPS kódja be sem kerül a csomagba. */
export interface LinkApi { create: (o: LinkOpts) => Linked; tick: (L: Linked) => void; is: (x: unknown) => x is Linked; scenarios: { id: string; label: string; start: string }[] }
/** napok másodpercenként az egyes sebességfokozatokban */
const RATE = [0, 2, 12, 80];

export class App {
  m: MWorld | null = null; L: Linked | null = null; store = new Store(); saves: SaveHead[] = [];
  screen: Screen = 'overview'; view = ''; sheets: Sheet[] = []; speed = 0; jump = 0; jumpAll = 0; menu = false; busy = '';
  toast: { text: string; bad: boolean; until: number } | null = null; ui: Record<string, unknown> = {}; figs = new Set<string>();
  theme: 'auto' | 'dark' | 'light' = (kv.get('zm-theme') as 'auto' | 'dark' | 'light' | null) ?? 'auto'; autosave = kv.get('zm-autosave') !== '0';
  private acc = 0; private last = 0; private dirty = true; private lastDraw = 0; private savedYear = -1e9;
  readonly link: LinkApi | null; private paint: (a: App) => void;
  /** A legutóbb mentett vagy betöltött játékállás azonosítója: a befogadó felület ebből folytatja a játékot, ha a lapot újratölti. */
  resume = ''; onResume: (() => void) | null = null;
  directOn = false;
  constructor(link: LinkApi | null, paint: (a: App) => void) { this.link = link; this.paint = paint; }

  /** a megtekintett intézmény (alapértelmezés: a kiemelt) */
  get i(): Inst { const m = this.m!; return (!m.insts[this.view]?.closed && m.insts[this.view]) || m.insts[m.focus]; }
  /** a játékos karaktere, ha maga irányítja (megfigyelő módban nincs: akkor a gép viszi, és a felület megfigyelőként viselkedik) */
  get me(): P | undefined { return this.m && this.m.mode === 'play' ? me(this.m) : undefined; }
  /** a játékos karaktere akkor is, ha megfigyelő módban a gép viszi */
  get char(): P | undefined { return this.m ? me(this.m) : undefined; }
  /** homokozóban a javaslatok szavazás nélkül, azonnal életbe lépnek-e (a felület kapcsolója, a világ állapotának nem része) */
  get direct(): boolean { return !!this.m?.sandbox && this.directOn; }
  /** szabadon áthelyezhető-e a kiemelt intézmény: megfigyelő módban, vagy ha a karakter nem tartozik intézményhez */
  get free(): boolean { return !!this.m && (this.m.mode === 'observer' || !this.char?.inst); }
  /** tehet-e javaslatot a megtekintett intézményben: a tagjaként, vagy homokozóban közvetlen szerkesztéssel bárhol */
  get member(): boolean { if (this.direct) return true; const p = this.me; return !!p && p.inst === this.i.id && p.kind !== 'alum'; }
  get dark(): boolean { return this.theme === 'auto' ? !(typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: light)').matches) : this.theme === 'dark'; }
  draw(): void { this.dirty = true; }
  get<T>(k: string, def: T): T { return (this.ui[k] as T | undefined) ?? def; }
  set(k: string, v: unknown): void { this.ui[k] = v; this.draw(); }
  fig(k: string): [boolean, () => void] { return [this.figs.has(k), () => { if (this.figs.has(k)) this.figs.delete(k); else this.figs.add(k); this.draw(); }]; }
  go(s: Screen): void { this.screen = s; this.menu = false; this.sheets = []; this.draw(); }
  open(k: Sheet['k'], id: string): void { const t = this.sheets[this.sheets.length - 1]; if (!t || t.k !== k || t.id !== id) this.sheets.push({ k, id }); this.draw(); }
  back(): void { this.sheets.pop(); this.draw(); }
  close(): void { this.sheets = []; this.draw(); }
  watch(id: string): void { this.view = id; this.sheets = []; this.draw(); }
  say(text: string, bad = false): void { this.toast = { text, bad, until: performance.now() + (bad ? 5200 : 3200) }; this.draw(); }
  applyTheme(): void { document.documentElement.dataset.theme = this.dark ? 'dark' : 'light'; document.querySelector('meta[name=theme-color]')?.setAttribute('content', this.dark ? '#131110' : '#f0ebe2'); }
  setTheme(t: 'auto' | 'dark' | 'light'): void { this.theme = t; kv.set('zm-theme', t); this.applyTheme(); this.draw(); }
  /** A játékos parancsa: a szimuláció dönti el, végrehajtható-e; a válasz üzenetként jelenik meg. */
  cmd(c: Command, quiet = false): Res { const r = exec(this.m!, c); if (!r.ok) this.say(r.msg || 'Ez most nem lehetséges.', true); else if (r.msg && !quiet) this.say(r.msg); this.draw(); return r; }
  /** Javaslat a megtekintett intézményben: szabályosan a szenátus, a rektor vagy a tanszék elé kerül; homokozóban, közvetlen szerkesztéssel azonnal életbe lép. */
  propose(kind: string, data: Record<string, unknown>): void { if (this.direct) this.cmd({ k: 'sandbox', op: 'enact', inst: this.i.id, kind, data }); else this.cmd({ k: 'propose', kind, data }); }
  setDirect(on: boolean): void { this.directOn = on; this.draw(); }
  /** A megfigyelő mód be- és kikapcsolása játék közben. Karakter nélkül a Megfigyelő mód képernyőre visz, ahol be lehet lépni a játékba. */
  observe(on: boolean): void { if (!this.m) return; if (!this.char) { this.go('career'); if (!on) this.say('Nincs karaktered: itt léphetsz be a játékba.'); return; } if (this.cmd({ k: 'observe', on }).ok) { this.view = ''; this.sheets = []; } }
  /** Belépés a játékba megfigyelő módból: új szereplővel a megtekintett intézményben, vagy egy meglévő generált szereplő átvételével. */
  join(c: Command): void { if (this.cmd(c).ok) { this.view = ''; this.sheets = []; this.directOn = false; this.go('career'); } }
  /**
   * Homokozó-ág a mostani állapotból: a játék másolata homokozóként folytatódik, az eredeti játék és a mentései érintetlenek.
   * A másolás előtt az eredeti állás elmentődik, hogy később onnan is folytatható legyen.
   */
  async branch(): Promise<void> {
    const m = this.m; if (!m || m.sandbox) return; this.speed = 0; this.jump = 0;
    try { await this.save(false); const b = structuredClone(this.body()); toSandbox(b.zm); this.restore(b); this.mark(''); this.screen = 'sandbox'; await this.save(false); this.say('Homokozó-ág nyílt: az eredeti játék mentve maradt.'); }
    catch (e) { this.say(`A homokozó-ág megnyitása nem sikerült: ${e instanceof Error ? e.message : String(e)}`, true); }
    this.draw();
  }

  /** Új világ. A felépítés egy-két másodperc, ezért előbb kirajzoljuk a várakozó üzenetet. */
  begin(o: StartOpts): void {
    this.busy = o.linked ? 'A zenei és a politikai világ felépítése…' : 'A világ felépítése…'; this.draw();
    setTimeout(() => {
      try {
        const base = { seed: o.seed || 'zeneakademia', focus: o.focus, role: o.role, name: o.name, sex: o.sex, major: o.major, sandbox: o.sandbox };
        if (o.linked && this.link) { this.L = this.link.create({ ...base, scenario: o.scenario }); this.m = this.L.zm; } else { this.L = null; this.m = newWorld({ ...base, year: o.year }); }
        this.enter();
      } catch (e) { this.say(`A világ felépítése nem sikerült: ${e instanceof Error ? e.message : String(e)}`, true); }
      this.busy = ''; this.draw();
    }, 30);
  }
  private enter(): void { this.view = ''; this.sheets = []; this.speed = 0; this.jump = 0; this.screen = 'overview'; this.savedYear = acadYear(this.m!); this.ui = {}; this.directOn = !!this.m!.sandbox && this.m!.mode === 'observer'; }
  quit(): void { this.m = null; this.L = null; this.speed = 0; this.jump = 0; this.mark(''); void this.refresh(); this.draw(); }
  private mark(id: string): void { this.resume = id; this.onResume?.(); }
  private stepDay(): void { if (this.L && this.link) this.link.tick(this.L); else tick(this.m!); }
  /** A játékos döntésére vár-e az idő (ha kérte a megállást). */
  blocked(): boolean { const m = this.m!, pl = m.player; return !!pl && !pl.auto && m.settings.pause && (pl.inbox.length > 0 || pending(m)); }
  skip(days: number): void { if (this.blocked()) { this.say('Előbb döntened kell a rád váró ügyekben (Pályám).', true); return; } this.jump = this.jumpAll = days; this.speed = 0; this.draw(); }
  setSpeed(s: number): void { if (s && this.blocked()) { this.say('Előbb döntened kell a rád váró ügyekben (Pályám).', true); return; } this.speed = s; this.jump = 0; this.draw(); }
  /** Egy képkocka: idő léptetése a sebesség szerint, majd rajzolás (futás közben ritkítva). */
  frame(now: number): void {
    const dtm = Math.min(250, now - this.last); this.last = now; const m = this.m;
    if (m && (this.speed || this.jump)) {
      const t0 = performance.now(); let n = 0;
      try {
        if (this.jump) { while (this.jump > 0 && performance.now() - t0 < 45) { if (this.blocked()) { this.jump = 0; this.say('Döntés vár rád: az idő megállt.'); break; } this.stepDay(); this.jump--; n++; } }
        else { this.acc += (RATE[this.speed] * dtm) / 1000; while (this.acc >= 1 && performance.now() - t0 < 30) { if (this.blocked()) { this.speed = 0; this.acc = 0; this.say('Döntés vár rád: az idő megállt.'); break; } this.stepDay(); this.acc--; n++; } if (this.acc > 4) this.acc = 4; }
      } catch (e) { this.speed = 0; this.jump = 0; this.say(`Hiba a szimulációban: ${e instanceof Error ? e.message : String(e)}`, true); }
      if (n) { this.dirty = true; if (this.autosave && acadYear(m) !== this.savedYear) { this.savedYear = acadYear(m); void this.save(true); } }
    }
    if (this.toast && now > this.toast.until) { this.toast = null; this.dirty = true; }
    if (this.dirty && now - this.lastDraw > (this.speed || this.jump ? 150 : 0)) { this.dirty = false; this.lastDraw = now; this.paint(this); }
  }
  // ---------------------------------------------------------------- mentések
  private body(): SaveBody { return this.L ? { zm: this.m!, link: this.L } : { zm: this.m! }; }
  private restore(b: SaveBody): void { if (b.link && this.link?.is(b.link)) { this.L = b.link; this.m = this.L.zm; } else if (b.link) throw new Error('Ez közös (összekapcsolt) mentés: a politikai szimulációt is tartalmazó változatban tölthető be.'); else { this.L = null; this.m = b.zm; } if (this.m) migrateProfiles(this.m); this.enter(); }
  async refresh(): Promise<void> { try { this.saves = await this.store.list(); } catch { this.saves = []; } this.draw(); }
  async save(auto = false): Promise<void> {
    const m = this.m; if (!m) return; const p = this.char, f = m.insts[m.focus];
    const id = `${m.id}-${auto ? 'auto' + (acadYear(m) % 8) : Date.now().toString(36)}`;
    try { await this.store.put({ id, name: `${f.short}, ${acadYear(m)}/${String((acadYear(m) + 1) % 100).padStart(2, '0')}. tanév`, day: m.day, at: Date.now(), auto, inst: f.name, who: p ? (m.mode === 'observer' ? `megfigyelő (karakter: ${p.name})` : p.name) : 'megfigyelő', linked: !!this.L, dataVersion: m.dataVersion, ...(m.sandbox ? { sandbox: true } : {}) }, this.body()); const l = await this.store.list(); for (const id of prune(l)) await this.store.del(id); await this.refresh(); if (this.m === m) this.mark(id); if (!auto) this.say('A játékállás elmentve.'); }
    catch (e) { if (!auto) this.say(`A mentés nem sikerült: ${e instanceof Error ? e.message : String(e)}`, true); }
  }
  async load(id: string): Promise<void> { try { this.restore(await this.store.get(id)); this.mark(id); this.say('Betöltve.'); } catch (e) { this.say(e instanceof Error ? e.message : String(e), true); } this.draw(); }
  async remove(id: string): Promise<void> { await this.store.del(id); await this.refresh(); }
  async exportFile(): Promise<void> {
    if (!this.m) return; const t = await this.store.exportText(this.body()), base = `zeneakademia-${this.m.insts[this.m.focus].id}-${acadYear(this.m)}`;
    // Beágyazott megjelenítőben a lap maga nem indíthat letöltést: ott a befogadó felület letöltési szolgáltatása menti a fájlt (szöveges kiterjesztéssel, mert csak azt fogadja el).
    const host = (globalThis as { claude?: { use?: (n: string) => Promise<{ save(r: { filename: string; data: string }): Promise<unknown> } | null> } }).claude;
    if (host?.use) {
      const dl = await Promise.race([host.use('downloads').catch(() => null), new Promise<null>((ok) => setTimeout(() => ok(null), 4000))]);
      if (!dl) { this.say('Ebben a nézetben a fájlba mentés nem érhető el. A „Mentés most” a böngészőben tárolja a játékállást.', true); return; }
      try { await dl.save({ filename: `${base}.txt`, data: t }); this.say('A mentésfájl elkészült.'); }
      catch (e) { const c = (e as { code?: string } | null)?.code; this.say(c === 'declined' ? 'A fájlba mentés megszakítva.' : 'A fájlba mentés ebben a nézetben nem sikerült.', c !== 'declined'); }
      return;
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'text/plain' })); a.download = `${base}.zmsave`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  async importText(t: string): Promise<void> { try { this.restore(await this.store.importText(t)); this.say('A mentés betöltve.'); } catch (e) { this.say(e instanceof Error ? e.message : String(e), true); } this.draw(); }
  setAutosave(v: boolean): void { this.autosave = v; kv.set('zm-autosave', v ? '1' : '0'); this.draw(); }
}
