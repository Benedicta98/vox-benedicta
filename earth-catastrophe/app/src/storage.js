// Save-game storage in the player's browser: IndexedDB when available, memory otherwise
// (some embedded frames block storage). Saves are plain JSON bundles.

const DB = 'earth-catastrophe', STORE = 'saves';

function openDb() {
  return new Promise((resolve, reject) => {
    let req;
    try {
      req = indexedDB.open(DB, 1);
    } catch (err) {
      reject(err);
      return;
    }
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx(db, mode, run) {
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const out = run(t.objectStore(STORE));
    t.oncomplete = () => resolve(out && 'result' in out ? out.result : undefined);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

export class SaveStore {
  constructor() {
    this._memory = new Map();
    this._db = null;
    /** True when saves survive a reload. */
    this.persistent = false;
    this.ready = openDb().then(
      (db) => { this._db = db; this.persistent = true; },
      () => { this._db = null; this.persistent = false; },
    );
  }

  /** Lists saves without their payload: [{ id, name, savedAt, tick, date, mode, branches }] newest first. */
  async list() {
    await this.ready;
    let rows;
    if (this._db) rows = await tx(this._db, 'readonly', (s) => s.getAll());
    else rows = [...this._memory.values()];
    return rows.map(({ bundle, ...meta }) => meta).sort((a, b) => b.savedAt - a.savedAt);
  }

  async get(id) {
    await this.ready;
    if (this._db) return (await tx(this._db, 'readonly', (s) => s.get(id))) || null;
    return this._memory.get(id) || null;
  }

  /** Stores a save record { id, name, savedAt, tick, date, mode, branches, bundle }. */
  async put(record) {
    await this.ready;
    if (this._db) {
      try {
        await tx(this._db, 'readwrite', (s) => s.put(record));
        return;
      } catch (err) {
        console.warn('[saves] IndexedDB write failed, keeping the save in memory', err);
        this.persistent = false;
        this._db = null;
      }
    }
    this._memory.set(record.id, record);
  }

  async remove(id) {
    await this.ready;
    if (this._db) await tx(this._db, 'readwrite', (s) => s.delete(id));
    this._memory.delete(id);
  }
}
