import { preferred } from '../server/language.js';

/** The bare address leads to the visitor's own language (see server/language.js). */
export function onRequest({ request }) {
  const to = new URL(`/${preferred(request.headers.get('Accept-Language'))}/`, request.url);
  return new Response(null, { status: 302, headers: { Location: to.href, Vary: 'Accept-Language', 'Cache-Control': 'private, no-store' } });
}
