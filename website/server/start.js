import { Refusal } from './http.js';

/**
 * Until its database and storage are connected, the site shows what it was built with: the works, the videos and
 * the photographs lie next to the pages (scripts/portal.mjs puts them there). They can be read, not changed.
 */
export function withStart(env, request) {
  if (env.DB) return env;
  const asset = (path) => env.ASSETS.fetch(new URL(`/start/${path}`, request.url));
  let rows;
  const table = async (name) => (await (rows ??= asset('rows.json').then((r) => (r.ok ? r.json() : {}))))[name] ?? [];
  const prepare = (sql) => {
    const [, name, key] = /^select [\w*, ]+ from (photos|works|settings)(?: where (id|name) = \?| order by position, id)$/.exec(sql) ?? [];
    if (!name) throw new Refusal(503, 'not_connected');
    return {
      all: async () => ({ results: await table(name) }),
      bind: (value) => ({ first: async () => (await table(name)).find((r) => r[key] === value) ?? null }),
    };
  };
  const get = async (key) => {
    const [, id, size] = key.split('/');
    const r = await asset(`${id}-${size}.webp`);
    return r.ok ? r.body : null;
  };
  return { ...env, unconnected: true, DB: { prepare }, FILES: { get } };
}
