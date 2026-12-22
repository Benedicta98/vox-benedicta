import { json, Refusal, sameOrigin } from '../../server/http.js';
import { store } from '../../server/irz.js';
import { apply, contact, messages } from '../../server/messages.js';
import { addPhoto, adminPhotos, changePhoto, orderPhotos, photoFile, publicPhotos } from '../../server/photos.js';
import { adminRepertoire, deleteWork, publicRepertoire, saveWork } from '../../server/repertoire.js';
import { withStart } from '../../server/start.js';
import { guard, session } from '../../server/studio.js';
import { adminVideos, changeVideo, connection, publicVideos, syncNow, thumbnail } from '../../server/videos.js';

/** Everything the website answers dynamically, under /api. */
async function answer({ request, env, params, waitUntil }) {
  const url = new URL(request.url);
  const path = params.path ?? [];
  const [area, a, b, c] = path;
  const at = `${request.method === 'HEAD' ? 'GET' : request.method} ${path.join('/')}`;
  if (area === 'store') return store(request, env, url.pathname.slice('/api/store/'.length));
  if (at === 'GET repertoire') return publicRepertoire(env);
  if (at === 'GET media/photos') return publicPhotos(url, env);
  if (at.startsWith('GET media/photos/') && path.length === 4) return photoFile(env, b, c, false);
  if (at === 'GET video-library') return publicVideos(url, env, waitUntil);
  if (at.startsWith('GET video-thumbnail/') && path.length === 2) return thumbnail(env, a);
  if (at === 'POST contact') return contact(request, env, waitUntil);
  if (at === 'POST apply') return apply(request, env, waitUntil);
  if (area === 'admin') {
    if (a === 'session') return session(request, env);
    await guard(request, env);
    if (request.method !== 'GET') sameOrigin(request);
    const thing = b === undefined ? `${request.method} ${a}` : `${request.method} ${a}/*`;
    if (path.length > 4) throw new Refusal(404, 'not_found');
    if (path.length === 4) {
      if (request.method === 'GET' && a === 'photos') return photoFile(env, b, c, true);
      throw new Refusal(404, 'not_found');
    }
    switch (thing) {
      case 'GET photos':
        return adminPhotos(env);
      case 'POST photos':
        return addPhoto(request, env);
      case 'PATCH photos':
        return orderPhotos(request, env);
      case 'PATCH photos/*':
        return changePhoto(request, env, b);
      case 'GET repertoire':
        return adminRepertoire(env);
      case 'POST repertoire':
        return saveWork(request, env);
      case 'PATCH repertoire/*':
        return saveWork(request, env, b);
      case 'DELETE repertoire/*':
        return deleteWork(request, env, b);
      case 'GET videos':
        return adminVideos(env);
      case 'PATCH videos/*':
        return changeVideo(request, env, b);
      case 'POST sync':
        return syncNow(env);
      case 'GET youtube/*':
      case 'POST youtube/*':
        if (b === 'connection') return connection(request, env);
        break;
      case 'GET messages':
      case 'PATCH messages/*':
      case 'DELETE messages/*':
        return messages(request, env, b);
    }
  }
  throw new Refusal(404, 'not_found');
}

export async function onRequest(context) {
  try {
    return await answer({ ...context, env: withStart(context.env, context.request), waitUntil: context.waitUntil.bind(context) });
  } catch (e) {
    if (e instanceof Refusal) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: 'server_error' }, 500);
  }
}
