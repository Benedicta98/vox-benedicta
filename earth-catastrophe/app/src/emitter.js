// Minimal event emitter for the presentation layer.
export class Emitter {
  constructor() {
    this._subs = new Map();
  }

  /** Subscribes; returns an unsubscribe function. */
  on(name, fn) {
    if (!this._subs.has(name)) this._subs.set(name, new Set());
    this._subs.get(name).add(fn);
    return () => this.off(name, fn);
  }

  off(name, fn) {
    const set = this._subs.get(name);
    if (set) set.delete(fn);
  }

  emit(name, payload) {
    const set = this._subs.get(name);
    if (!set) return;
    for (const fn of [...set]) {
      try {
        fn(payload);
      } catch (err) {
        console.error(`[emitter] listener for "${name}" failed`, err);
      }
    }
  }
}
