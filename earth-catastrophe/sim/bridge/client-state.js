// Reference client: folds bridge messages (hello, snapshot, delta, fields) into the
// world state a renderer keeps. The Unreal subsystem (UECBridgeSubsystem) mirrors this
// logic in C++; JS clients (tests, spectators, recordings) use it directly.
//
// Pure: no I/O.

import { PROTOCOL, PROTOCOL_VERSION } from './source.js';

/** Event views carry the last few log entries (protocol.js → MAX_LOG_TAIL). */
const LOG_TAIL = 8;

export function createClientState() {
  return {
    ready: false,          // true once a snapshot has been applied
    hello: null,
    tick: -1,
    time: null,
    globals: {},
    /** id → event view (active events only) */
    events: new Map(),
    /** id → city row (only cities the server has sent: deviating from pristine) */
    cities: new Map(),
    /** id → country row */
    countries: new Map(),
    /** name → encoded grid field (latest) */
    fields: {},
    fieldsTick: -1,
  };
}

/**
 * Applies one server message. Returns the notifications a renderer would raise, in order:
 *   { kind: 'eventStarted' | 'eventUpdated' | 'eventEnded', event }
 *   { kind: 'cityChanged', city }
 *   { kind: 'timeChanged', time }
 *   { kind: 'signal', signal }
 * Deltas that do not continue from the client's tick are rejected with an error (the
 * client must ask for a new snapshot).
 */
export function applyMessage(state, msg) {
  const out = [];
  if (!msg || typeof msg !== 'object') return out;
  switch (msg.kind) {
    case 'hello':
      if (msg.format !== PROTOCOL) throw new Error(`Unexpected protocol "${msg.format}"`);
      if (msg.version > PROTOCOL_VERSION) throw new Error(`Bridge protocol v${msg.version} is newer than this client (v${PROTOCOL_VERSION})`);
      state.hello = msg;
      break;

    case 'snapshot': {
      const before = state.events;
      state.events = new Map();
      for (const ev of msg.events) {
        state.events.set(ev.id, ev);
        out.push({ kind: before.has(ev.id) ? 'eventUpdated' : 'eventStarted', event: ev });
      }
      for (const [id, ev] of before) if (!state.events.has(id)) out.push({ kind: 'eventEnded', event: ev });
      state.cities = new Map();
      for (const row of msg.cities.rows) { state.cities.set(row.id, row); out.push({ kind: 'cityChanged', city: row }); }
      if (msg.countries) {
        state.countries = new Map();
        for (const row of msg.countries.rows) state.countries.set(row.id, row);
      }
      state.globals = { ...msg.globals };
      if (msg.fields) { Object.assign(state.fields, msg.fields); state.fieldsTick = msg.tick; }
      state.tick = msg.tick;
      state.time = msg.time;
      state.ready = true;
      out.push({ kind: 'timeChanged', time: msg.time });
      break;
    }

    case 'delta': {
      if (!state.ready) break; // deltas before the first snapshot are meaningless
      if (msg.fromTick !== state.tick) throw new Error(`Delta gap: client at tick ${state.tick}, delta starts at ${msg.fromTick}`);
      for (const ev of msg.events.created) {
        if (ev.endTick < 0) state.events.set(ev.id, ev);
        out.push({ kind: 'eventStarted', event: ev });
      }
      for (const d of msg.events.updated) {
        const ev = state.events.get(d.id);
        if (!ev) continue;
        const next = { ...ev, ...d };
        state.events.set(d.id, next);
        out.push({ kind: 'eventUpdated', event: next });
      }
      for (const d of msg.events.ended) {
        const ev = state.events.get(d.id) || msg.events.created.find((e) => e.id === d.id) || { id: d.id };
        state.events.delete(d.id);
        out.push({ kind: 'eventEnded', event: { ...ev, ...d } });
      }
      for (const row of msg.cities) { state.cities.set(row.id, row); out.push({ kind: 'cityChanged', city: row }); }
      if (msg.countries) for (const row of msg.countries) state.countries.set(row.id, row);
      if (msg.globals) Object.assign(state.globals, msg.globals);
      const fresh = new Set(msg.events.created.map((e) => e.id));
      for (const s of msg.signals) {
        // Keep the event's log tail current (created events already carry theirs).
        if (s.name === 'event:log' && !fresh.has(s.eventId)) {
          const ev = state.events.get(s.eventId);
          if (ev) state.events.set(s.eventId, { ...ev, log: [...(ev.log || []), s.entry].slice(-LOG_TAIL) });
        }
        out.push({ kind: 'signal', signal: s });
      }
      state.tick = msg.tick;
      state.time = msg.time;
      out.push({ kind: 'timeChanged', time: msg.time });
      break;
    }

    case 'deltas': {
      // Answer to GET /v1/delta: a list of deltas, or a snapshot when the cursor was too old.
      if (msg.snapshot) out.push(...applyMessage(state, msg.snapshot));
      for (const d of msg.deltas) out.push(...applyMessage(state, d));
      break;
    }

    case 'fields':
      Object.assign(state.fields, msg.fields);
      state.fieldsTick = msg.tick;
      break;

    default:
      break;
  }
  return out;
}

/** Active events as an array sorted by id (the order `snapshot.events` uses). */
export function activeEvents(state) {
  return [...state.events.values()].sort((a, b) => a.id - b.id);
}
