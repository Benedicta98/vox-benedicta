const API = import.meta.env.BASE_URL + 'api';
/** Address of a file the server hands out, for players and downloads. */
export const fileUrl = (path: string) => API + path;

/** A refusal from the server, or no server at all (code "offline"). */
export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, readonly detail = '') { super(code); }
  get offline() { return this.code === 'offline'; }
}

let onWaking = (_: boolean) => {};
/** A free server falls asleep when nobody uses it; the first request waits until it is up again. */
export const whenWaking = (f: (waking: boolean) => void) => { onWaking = f; };
const WAKE_PAUSE = 3000, WAKE_TRIES = 50;

let onSignedOut = () => {};
export const whenSignedOut = (f: () => void) => { onSignedOut = f; };

export async function send(method: string, path: string, body?: BodyInit | null, type?: string, signal?: AbortSignal, tries = 0): Promise<Response> {
  let r: Response;
  try {
    r = await fetch(API + path, { method, body, signal, credentials: 'same-origin', headers: { 'X-IRZ': '1', ...(type ? { 'Content-Type': type } : {}) } });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new ApiError(0, 'offline');
  }
  if (r.ok) { if (tries) onWaking(false); return r; }
  let code = 'server_error', detail = '';
  try { const e = await r.json(); code = e.error ?? code; detail = e.detail ?? ''; } catch { /* a proxy's own page */ if (r.status >= 502) code = 'offline'; }
  // Only sent while the server has not seen the request at all, so asking again is safe.
  if (code === 'waking' && tries < WAKE_TRIES) {
    onWaking(true);
    await new Promise(f => setTimeout(f, WAKE_PAUSE));
    signal?.throwIfAborted();
    return send(method, path, body, type, signal, tries + 1);
  }
  if (tries) onWaking(false);
  if (r.status === 401 && code === 'signed_out') onSignedOut();
  throw new ApiError(r.status, code, detail);
}

const json = async <T>(r: Promise<Response>): Promise<T> => (await r).json();
export const get = <T>(path: string, signal?: AbortSignal) => json<T>(send('GET', path, null, undefined, signal));
export const post = <T = unknown>(path: string, body: unknown = {}) => json<T>(send('POST', path, JSON.stringify(body), 'application/json'));
export const put = <T = unknown>(path: string, body: unknown = {}) => json<T>(send('PUT', path, JSON.stringify(body), 'application/json'));
export const patch = <T = unknown>(path: string, body: unknown = {}) => json<T>(send('PATCH', path, JSON.stringify(body), 'application/json'));
export const del = (path: string) => json<unknown>(send('DELETE', path));

export function query(q: Record<string, string | number | boolean | null | undefined>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v !== null && v !== undefined && v !== '') p.set(k, v === true ? '1' : v === false ? '0' : String(v));
  const s = p.toString();
  return s ? '?' + s : '';
}

/** Sends one file as it is; XHR, because it alone can tell how far an upload has come. */
export async function upload<T>(path: string, file: Blob, progress?: (part: number) => void): Promise<T> {
  // A sleeping server is woken by a small question, not by the whole file.
  await get('/pulse');
  return new Promise((done, fail) => {
    const x = new XMLHttpRequest();
    x.open('POST', API + path);
    x.setRequestHeader('X-IRZ', '1');
    x.setRequestHeader('Content-Type', 'application/octet-stream');
    x.upload.onprogress = e => { if (e.lengthComputable) progress?.(e.loaded / e.total); };
    x.onerror = () => fail(new ApiError(0, 'offline'));
    x.onload = () => {
      let body: { error?: string; detail?: string } = {};
      try { body = JSON.parse(x.responseText); } catch { /* not JSON */ }
      if (x.status === 200) done(body as T);
      else fail(new ApiError(x.status, body.error ?? (x.status === 413 ? 'file_too_large' : 'server_error'), body.detail));
    };
    x.send(file);
  });
}

export const newKey = () => crypto.randomUUID();
