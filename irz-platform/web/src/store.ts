import { createStore, delMany, entries, get as load, set as save, setMany } from 'idb-keyval';
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { ApiError, get, put, whenSignedOut, whenWaking } from './api';
import type { Entry, EntryIn, Pulse, Session, Today, World } from './types';

/** A value the whole app can watch. */
export class Signal<T> {
  private readonly watchers = new Set<() => void>();
  constructor(private v: T) {}
  get value() { return this.v; }
  set(v: T) { this.v = v; this.watchers.forEach(w => w()); }
  watch = (w: () => void) => { this.watchers.add(w); return () => { this.watchers.delete(w); }; };
}
export const useSignal = <T,>(s: Signal<T>): T => useSyncExternalStore(s.watch, () => s.value);

/** The device's own memory: the last known world and whatever still waits to be sent. */
const cache = createStore('irz-cache', 'kv');
const outbox = createStore('irz-outbox', 'kv');
const quiet = async <T,>(p: Promise<T>): Promise<T | undefined> => { try { return await p; } catch { return undefined; } };

export const session = new Signal<Session | null>(null);
export const pulse = new Signal<Pulse>({ unread: 0, questions: 0, latest: 0 });
export const online = new Signal(true);
export const waiting = new Signal<EntryIn[]>([]);
/** The server was asleep and is on its way. */
export const waking = new Signal(false);
whenWaking(w => waking.set(w));

export async function refreshSession(): Promise<Session> {
  try {
    const s = await get<Session>('/session');
    session.set(s);
    if (s.pulse) pulse.set(s.pulse);
    online.set(true);
    await quiet(s.user ? save('session', s, cache) : Promise.resolve());
    return s;
  } catch (e) {
    // Without a connection the last signed-in person can still read and write; the server checks later.
    const kept = e instanceof ApiError && e.offline ? await quiet(load<Session>('session', cache)) : undefined;
    if (!kept) throw e;
    online.set(false);
    session.set(kept);
    return kept;
  }
}

/** Signing out (or being signed out) takes everything about the person off this device. */
export async function forget() {
  worlds.clear();
  written.clear();
  await quiet(entries(cache).then(l => delMany(l.map(([k]) => k), cache)));
  await quiet(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('irz-files')).map(k => caches.delete(k)))));
}
whenSignedOut(() => { const s = session.value; if (s?.user) { session.set({ ...s, user: null }); void forget(); } });

// ---------------------------------------------------------------- worlds

export interface Seen { world: World | null; error: ApiError | null; stale: boolean }
const worlds = new Map<string, Signal<Seen>>();
const running = new Map<string, Promise<void>>();
const worldOf = (who: string) => { let s = worlds.get(who); if (!s) { s = new Signal<Seen>({ world: null, error: null, stale: true }); worlds.set(who, s); } return s; };

export function refreshWorld(who: string | number = 'me'): Promise<void> {
  const key = String(who);
  const now = running.get(key);
  if (now) return now.then(() => undefined);
  const s = worldOf(key);
  const p = (async () => {
    if (!s.value.world) { const kept = await quiet(load<World>('world:' + key, cache)); if (kept && !s.value.world) s.set({ world: kept, error: null, stale: true }); }
    try {
      const world = await get<World>('/world/' + key);
      online.set(true);
      s.set({ world, error: null, stale: false });
      await quiet(save('world:' + key, world, cache));
    } catch (e) {
      const error = e instanceof ApiError ? e : new ApiError(0, 'server_error');
      if (error.offline) online.set(false);
      s.set({ ...s.value, error, stale: true });
    }
  })().finally(() => running.delete(key));
  running.set(key, p);
  return p;
}

/** What is known of a learner's world right now. */
export const worldNow = (who: string | number = 'me') => worldOf(String(who)).value.world;

/** One learner's world: at once from memory, then fresh from the server. */
export function useWorld(who: string | number = 'me'): Seen & { refresh: () => Promise<void> } {
  const key = String(who);
  const seen = useSignal(worldOf(key));
  useEffect(() => { if (worldOf(key).value.stale) void refreshWorld(key); }, [key]);
  // Waits out a load that began before the change it should show.
  const refresh = useCallback(async () => { await running.get(key); await refreshWorld(key); }, [key]);
  return { ...seen, refresh };
}

/** Asks the server; without a connection gives back what it said the last time. */
export async function remembered<T>(name: string, ask: Promise<T>): Promise<T> {
  try {
    const t = await ask;
    await quiet(save(name, t, cache));
    return t;
  } catch (e) {
    const kept = e instanceof ApiError && e.offline ? await quiet(load<T>(name, cache)) : undefined;
    if (kept) return kept;
    throw e;
  }
}
export const today = (path: string) => remembered('today', get<Today>(path));

// ---------------------------------------------------------------- what waits to be sent

interface Waiting { user: number; entry: EntryIn; since: number }

async function mine(): Promise<[string, Waiting][]> {
  const id = session.value?.user?.id;
  const all = (await quiet(entries<string, Waiting>(outbox))) ?? [];
  return all.filter(([, w]) => w.user === id).sort((a, b) => a[1].since - b[1].since);
}
const count = async () => waiting.set((await mine()).map(([, w]) => w.entry).filter(e => !e.draft));

let flushing: Promise<void> | null = null;
/** Sends what waits, oldest first. The client's key makes a repeated send harmless. */
export function flush(): Promise<void> {
  flushing ??= (async () => {
    let sent = 0;
    for (const [key, w] of await mine()) {
      try {
        await put('/journal', w.entry);
        // Only if nothing newer was written meanwhile.
        const now = await load<Waiting>(key, outbox);
        if (now && now.since === w.since) await delMany([key], outbox);
        if (!w.entry.draft) sent++;
      } catch (e) {
        if (!(e instanceof ApiError) || e.offline || e.status === 401 || e.status >= 500 || e.status === 429) { if (e instanceof ApiError && e.offline) online.set(false); break; }
        // Refused for good (its work was deleted, say): keep the words, drop what they pointed at.
        const { clientKey, note, discovery, minutes, at, feel, perspective } = w.entry;
        const plain = { clientKey, note, discovery, minutes, at, feel, perspective, private: w.entry.private, draft: w.entry.draft };
        try { await put('/journal', plain); } catch { break; }
        await delMany([key], outbox);
      }
    }
    if (sent) await refreshWorld('me');
    await count();
  })().finally(() => { flushing = null; });
  return flushing;
}

/** What this device itself wrote last, by the entry's key. */
const written = new Map<string, EntryIn>();

/** Writes an entry on this device first, then to the server. Never fails for lack of a connection. */
export async function writeEntry(entry: EntryIn): Promise<'sent' | 'kept'> {
  const user = session.value?.user?.id;
  if (!user) throw new ApiError(401, 'signed_out');
  const full = { at: Date.now(), ...entry };
  written.set(entry.clientKey, full);
  await setMany([[entry.clientKey, { user, entry: full, since: Date.now() + Math.random() } satisfies Waiting]], outbox);
  await flushing;
  await flush();
  const left = await load(entry.clientKey, outbox);
  return left ? 'kept' : 'sent';
}

/**
 * An entry as it stands now, for going on with it: what still waits here to be sent, else what the server knows.
 * Without a connection this device's own last word counts for more than an answer remembered from earlier.
 */
export async function entryNow(key: string): Promise<EntryIn | null> {
  await flushing;
  const waits = (await mine()).find(([k]) => k === key)?.[1].entry;
  if (waits) return waits;
  let fresh = true;
  try {
    const list = await remembered('journal:me:0', get<Entry[]>('/world/me/journal').catch(e => { fresh = false; throw e; }));
    return (fresh ? undefined : written.get(key)) ?? list.find(e => e.clientKey === key) ?? null;
  } catch { return written.get(key) ?? null; }
}

/** Keeps the app fresh while it is looked at: on return, on reconnecting, and once a minute. */
export function startUpkeep(): () => void {
  const wake = () => { if (document.visibilityState === 'visible' && session.value?.user) { void flush(); void beat(true); } };
  const beat = async (fresh = false) => {
    if (document.visibilityState !== 'visible' || !session.value?.user) return;
    try {
      const before = pulse.value, now = await get<Pulse>('/pulse');
      online.set(true);
      pulse.set(now);
      if (fresh || now.latest !== before.latest) for (const k of worlds.keys()) void refreshWorld(k);
    } catch (e) { if (e instanceof ApiError && e.offline) online.set(false); }
  };
  const t = setInterval(() => { void beat(); if (waiting.value.length) void flush(); }, 60_000);
  const off = () => online.set(false);
  document.addEventListener('visibilitychange', wake); window.addEventListener('online', wake); window.addEventListener('offline', off);
  void count().then(() => flush());
  return () => { clearInterval(t); document.removeEventListener('visibilitychange', wake); window.removeEventListener('online', wake); window.removeEventListener('offline', off); };
}
