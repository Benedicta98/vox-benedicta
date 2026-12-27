/** Mentések: IndexedDB, ha elérhető; különben a munkamenet memóriája. A világ tömörítve kerül a tárba. */
import type { World } from '../world/types.ts';
export interface SeenShow { id: string; day: number; kind: string; title: string; lines: { who: string; text: string }[] }
export interface Meta { name: string; created: number; shows: SeenShow[]; notes: { day: number; text: string }[] }
export interface SaveHead { id: string; branch: string; parent: string | null; name: string; day: number; at: number; auto: boolean; country: string; mode: string; who: string; reason: string; size: number; dataVersion: string }
interface Rec { head: SaveHead; body: Blob | string }
const DB = 'gps-mentesek', ST = 'saves';
const enc = async (s: string): Promise<Blob | string> => { if (typeof CompressionStream === 'undefined') return s; return new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('gzip'))).blob(); };
const dec = async (b: Blob | string): Promise<string> => (typeof b === 'string' ? b : new Response(b.stream().pipeThrough(new DecompressionStream('gzip'))).text());
export class Store {
  private db: IDBDatabase | null = null; private mem = new Map<string, Rec>(); persistent = false;
  async open(): Promise<void> { try { this.db = await new Promise<IDBDatabase>((ok, no) => { const q = indexedDB.open(DB, 1); q.onupgradeneeded = () => { q.result.createObjectStore(ST, { keyPath: 'head.id' }); }; q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); q.onblocked = () => no(new Error('foglalt')); setTimeout(() => no(new Error('időtúllépés')), 4000); }); this.persistent = true; } catch { this.db = null; this.persistent = false; } }
  private run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> { return new Promise((ok, no) => { const t = this.db!.transaction(ST, mode), q = f(t.objectStore(ST)); if (mode === 'readonly') q.onsuccess = () => ok(q.result); else t.oncomplete = () => ok(q.result); t.onerror = () => no(t.error); t.onabort = () => no(t.error); }); }
  async list(): Promise<SaveHead[]> { const l = this.db ? ((await this.run('readonly', (s) => s.getAll())) as Rec[]) : [...this.mem.values()]; return l.map((x) => x.head).sort((a, b) => b.at - a.at); }
  async put(head: Omit<SaveHead, 'size'>, w: World, meta: Meta): Promise<SaveHead> { const body = await enc(JSON.stringify({ world: w, meta })), h: SaveHead = { ...head, size: typeof body === 'string' ? body.length : body.size }, rec: Rec = { head: h, body }; if (this.db) { try { await this.run('readwrite', (s) => s.put(rec)); } catch (e) { this.mem.set(h.id, rec); throw e; } } else this.mem.set(h.id, rec); return h; }
  async get(id: string): Promise<{ world: World; meta: Meta }> { const r = this.mem.get(id) ?? (this.db ? ((await this.run('readonly', (s) => s.get(id))) as Rec | undefined) : undefined); if (!r) throw new Error('A mentés nem található.'); return JSON.parse(await dec(r.body)); }
  async del(id: string): Promise<void> { this.mem.delete(id); if (this.db) await this.run('readwrite', (s) => s.delete(id)); }
  /** szöveges kivitel: vágólapra vagy fájlba tehető */
  async exportText(w: World, meta: Meta): Promise<string> { const b = await enc(JSON.stringify({ world: w, meta })); if (typeof b === 'string') return 'GPS0:' + btoa(unescape(encodeURIComponent(b))); const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return 'GPS1:' + btoa(s); }
  async importText(t: string): Promise<{ world: World; meta: Meta }> { const s = t.replace(/\s+/g, ''), k = s.slice(0, 5), bad = 'A mentéskód hiányos vagy sérült. Másold be újra az egészet.'; if (k !== 'GPS0:' && k !== 'GPS1:') throw new Error('Ez nem a játék mentéskódja.'); let o: { world: World; meta: Meta }; try { const raw = atob(s.slice(5)); o = JSON.parse(k === 'GPS0:' ? decodeURIComponent(escape(raw)) : await dec(new Blob([Uint8Array.from(raw, (c) => c.charCodeAt(0))]))); } catch { throw new Error(bad); } if (!o.world?.nation || !o.world.countries) throw new Error('A mentés sérült.'); return o; }
}
/** ritkítás: az utolsó év mentései megmaradnak, a régebbiekből évente egy */
export function prune(l: SaveHead[], branch: string, max = 44): string[] { const a = l.filter((s) => s.branch === branch && s.auto).sort((x, y) => y.day - x.day); if (a.length <= max) return []; const y = new Set<number>(), out: string[] = []; a.forEach((s, i) => { const k = Math.floor(s.day / 365); if (i < 12 || /választás/i.test(s.reason)) { y.add(k); return; } if (y.has(k)) out.push(s.id); else y.add(k); }); return out; }
const mem = new Map<string, string>();
export const kv = { get: (k: string): string | null => { try { return localStorage.getItem(k) ?? mem.get(k) ?? null; } catch { return mem.get(k) ?? null; } }, set: (k: string, v: string): void => { mem.set(k, v); try { localStorage.setItem(k, v); } catch { /* a tárolás nem mindenütt engedélyezett */ } } };
