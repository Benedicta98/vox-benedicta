/** Mentések: IndexedDB, ha elérhető; különben a munkamenet memóriája. A világ tömörítve kerül a tárba (a GPS mentéstárának mintájára, saját adatbázisnévvel). */
import type { MWorld } from '../sim/types.ts';
/** A mentés törzse: önálló módban a zenei világ; összekapcsolt módban a közös állapot (a zenei és a politikai világ egymás mellett). */
export interface SaveBody { zm: MWorld; link?: unknown }
export interface SaveHead { id: string; name: string; day: number; at: number; auto: boolean; inst: string; who: string; linked: boolean; size: number; dataVersion: string; /** homokozó-világ mentése */ sandbox?: boolean }
interface Rec { head: SaveHead; body: Blob | string }
const DB = 'zm-mentesek', ST = 'saves';
const enc = async (s: string): Promise<Blob | string> => { if (typeof CompressionStream === 'undefined') return s; return new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('gzip'))).blob(); };
const dec = async (b: Blob | string): Promise<string> => (typeof b === 'string' ? b : new Response(b.stream().pipeThrough(new DecompressionStream('gzip'))).text());
export class Store {
  private db: IDBDatabase | null = null; private mem = new Map<string, Rec>(); persistent = false;
  async open(): Promise<void> { try { this.db = await new Promise<IDBDatabase>((ok, no) => { const q = indexedDB.open(DB, 1); q.onupgradeneeded = () => { q.result.createObjectStore(ST, { keyPath: 'head.id' }); }; q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); q.onblocked = () => no(new Error('foglalt')); setTimeout(() => no(new Error('időtúllépés')), 4000); }); this.persistent = true; } catch { this.db = null; this.persistent = false; } }
  private run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> { return new Promise((ok, no) => { const t = this.db!.transaction(ST, mode), q = f(t.objectStore(ST)); if (mode === 'readonly') q.onsuccess = () => ok(q.result); else t.oncomplete = () => ok(q.result); t.onerror = () => no(t.error); t.onabort = () => no(t.error); }); }
  async list(): Promise<SaveHead[]> { const l = this.db ? ((await this.run('readonly', (s) => s.getAll())) as Rec[]) : [...this.mem.values()]; return l.map((x) => x.head).sort((a, b) => b.at - a.at); }
  async put(head: Omit<SaveHead, 'size'>, body: SaveBody): Promise<SaveHead> { const b = await enc(JSON.stringify(body)), h: SaveHead = { ...head, size: typeof b === 'string' ? b.length : b.size }, rec: Rec = { head: h, body: b }; if (this.db) { try { await this.run('readwrite', (s) => s.put(rec)); } catch (e) { this.mem.set(h.id, rec); throw e; } } else this.mem.set(h.id, rec); return h; }
  async get(id: string): Promise<SaveBody> { const r = this.mem.get(id) ?? (this.db ? ((await this.run('readonly', (s) => s.get(id))) as Rec | undefined) : undefined); if (!r) throw new Error('A mentés nem található.'); return JSON.parse(await dec(r.body)); }
  async del(id: string): Promise<void> { this.mem.delete(id); if (this.db) await this.run('readwrite', (s) => s.delete(id)); }
  /** Szöveges kivitel: fájlba menthető, másik gépen visszatölthető. */
  async exportText(body: SaveBody): Promise<string> { const b = await enc(JSON.stringify(body)); if (typeof b === 'string') return 'ZM0:' + btoa(unescape(encodeURIComponent(b))); const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return 'ZM1:' + btoa(s); }
  async importText(t: string): Promise<SaveBody> {
    const s = t.replace(/\s+/g, ''), k = s.slice(0, 4), bad = 'A mentés hiányos vagy sérült.'; if (k !== 'ZM0:' && k !== 'ZM1:') throw new Error('Ez nem a Zeneakadémia Manager mentése.'); let o: SaveBody;
    try { const raw = atob(s.slice(4)); o = JSON.parse(k === 'ZM0:' ? decodeURIComponent(escape(raw)) : await dec(new Blob([Uint8Array.from(raw, (c) => c.charCodeAt(0))]))); } catch { throw new Error(bad); }
    if (!o.zm?.insts || !o.zm.people) throw new Error(bad); return o;
  }
}
/** Ritkítás: az automatikus mentésekből a legutóbbi nyolc marad meg. */
export const prune = (l: SaveHead[], keep = 8): string[] => l.filter((s) => s.auto).sort((a, b) => b.at - a.at).slice(keep).map((s) => s.id);
const mem = new Map<string, string>();
export const kv = { get: (k: string): string | null => { try { return localStorage.getItem(k) ?? mem.get(k) ?? null; } catch { return mem.get(k) ?? null; } }, set: (k: string, v: string): void => { mem.set(k, v); try { localStorage.setItem(k, v); } catch { /* a tárolás nem mindenütt engedélyezett */ } } };
