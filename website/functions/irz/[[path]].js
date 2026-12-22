import { json, Refusal } from '../../server/http.js';
import { api, app } from '../../server/irz.js';

/** The learning platform as a part of the site: its pages and the way to its server. */
export async function onRequest({ request, env, params }) {
  try {
    return await (params.path?.[0] === 'api' ? api(request, env) : app(request, env));
  } catch (e) {
    if (e instanceof Refusal) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: 'server_error' }, 500);
  }
}
