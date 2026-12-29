// Tiny bridge client for tests and for poking at a running server by hand:
//
//   node tests/bridge/client.js http://127.0.0.1:8792        prints what the server streams
//
// It keeps the world state with the reference reducer (sim/bridge/client-state.js) — the
// same logic the Unreal subsystem implements in C++.
import { request } from 'node:http';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { createClientState, applyMessage } from '../../sim/bridge/client-state.js';

export class BridgeClient {
  constructor(url) {
    this.url = url;
    this.state = createClientState();
    this.messages = [];      // every streamed message, in order
    this.notes = [];         // notifications raised by the reducer
    this._waiters = [];
    this._taken = new Set();
    this.closed = false;
  }

  /** One HTTP request. Resolves with { status, headers, body } (body parsed). */
  http(method, path, body, headers = {}) {
    return new Promise((res, rej) => {
      const data = body === undefined ? null : typeof body === 'string' ? body : JSON.stringify(body);
      const req = request(this.url + path, { method, agent: false, headers: { ...(data ? { 'content-type': 'application/json' } : {}), ...headers } }, (r) => {
        const chunks = [];
        r.on('data', (c) => chunks.push(c));
        r.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          res({ status: r.statusCode, headers: r.headers, body: text ? JSON.parse(text) : null });
        });
      });
      req.on('error', rej);
      req.end(data);
    });
  }

  async get(path) {
    const r = await this.http('GET', path);
    if (r.status !== 200) throw new Error(`${path}: ${r.status} ${r.body.error}`);
    return r.body;
  }

  async post(path, body) {
    const r = await this.http('POST', path, body);
    if (r.status !== 200) throw new Error(`${path}: ${r.status} ${r.body.error}`);
    return r.body;
  }

  /** Opens the event stream; resolves once the server answers. */
  connect(query = '', headers = {}) {
    return new Promise((res, rej) => {
      this.closed = false;
      this.req = request(`${this.url}/v1/stream${query}`, { agent: false, headers }, (r) => {
        let buffer = '';
        r.setEncoding('utf8');
        r.on('data', (chunk) => {
          buffer += chunk;
          for (let end = buffer.indexOf('\n\n'); end >= 0; end = buffer.indexOf('\n\n')) {
            this._frame(buffer.slice(0, end));
            buffer = buffer.slice(end + 2);
          }
        });
        r.on('close', () => { this.closed = true; this._wake(); });
        r.on('error', () => {});
        res(this);
      });
      this.req.on('error', rej);
      this.req.end();
    });
  }

  _frame(frame) {
    const data = [];
    for (const line of frame.split('\n')) {
      if (line.startsWith('data: ')) data.push(line.slice(6));
      else if (line.startsWith('id: ')) this.lastEventId = line.slice(4);
    }
    if (!data.length) return; // heartbeat comment
    const msg = JSON.parse(data.join('\n'));
    this.messages.push(msg);
    for (const n of applyMessage(this.state, msg)) this.notes.push(n);
    this._wake();
  }

  _wake() {
    const waiters = this._waiters;
    this._waiters = [];
    for (const w of waiters) w();
  }

  /** Oldest streamed message not yet handed out that matches (a kind or a predicate); waits for it. */
  async next(match, timeoutMs = 5000) {
    const test = typeof match === 'function' ? match : (m) => m.kind === match;
    const deadline = Date.now() + timeoutMs;
    let scanned = 0;
    for (;;) {
      for (; scanned < this.messages.length; scanned++) {
        if (this._taken.has(scanned) || !test(this.messages[scanned])) continue;
        this._taken.add(scanned);
        return this.messages[scanned];
      }
      if (this.closed) throw new Error('connection closed while waiting for a message');
      const left = deadline - Date.now();
      if (left <= 0) throw new Error(`timed out waiting for ${typeof match === 'string' ? match : 'a message'}`);
      await new Promise((res) => {
        const timer = setTimeout(res, left);
        this._waiters.push(() => { clearTimeout(timer); res(); });
      });
    }
  }

  async close() {
    if (this.req) this.req.destroy();
    this.closed = true;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const client = new BridgeClient(process.argv[2] || 'http://127.0.0.1:8792');
  await client.connect();
  for (;;) {
    let msg;
    try { msg = await client.next(() => true, 3600000); } catch { break; }
    if (msg.kind === 'hello') process.stdout.write(`${msg.source.label} · hello: v${msg.version}, seed ${msg.seed}, ${msg.world.counts.cities} cities, modules ${msg.modules.length}\n`);
    else if (msg.kind === 'snapshot') process.stdout.write(`snapshot @${msg.tick} ${msg.time.date}: ${msg.events.length} active events, ${msg.cities.rows.length} affected cities\n`);
    else if (msg.kind === 'delta') {
      const e = msg.events;
      if (e.created.length || e.ended.length || msg.signals.length) {
        process.stdout.write(`delta @${msg.tick} ${msg.time.date}: +${e.created.map((x) => `${x.type}#${x.id}`).join(' +')} ~${e.updated.length} -${e.ended.map((x) => `#${x.id}`).join(' -')} cities ${msg.cities.length} signals ${msg.signals.map((s) => s.name).join(',')}\n`);
      }
    } else process.stdout.write(`${msg.kind}: ${JSON.stringify(msg).slice(0, 200)}\n`);
  }
}
