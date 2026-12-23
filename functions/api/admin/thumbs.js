import { audit, clean, integer, json } from '../_shared.js';
import { requireAdmin } from './_auth.js';
import { THUMB_WIDTHS, thumbKey } from '../_thumbs.js';

const TYPES = ['image/webp', 'image/jpeg', 'image/png'];
const MAX_BYTES = 6 * 1024 * 1024;

export async function onRequest({ request, env }) {
  const auth = await requireAdmin(request, env, { csrf: request.method !== 'GET' });
  if (auth.response) return auth.response;
  if (!env.DB || !env.MEDIA) return json({ error: 'binding_missing', message: 'האחסון אינו מחובר.' }, 503);

  if (request.method === 'GET') {
    const largest = Math.max(...THUMB_WIDTHS), prefix = thumbKey('', largest), ready = new Set();
    let cursor;
    do {
      const page = await env.MEDIA.list({ prefix, cursor, limit: 1000 });
      page.objects.forEach(object => ready.add(object.key.slice(prefix.length)));
      cursor = page.truncated ? page.cursor : undefined;
    } while (cursor);
    const rows = await env.DB.prepare("SELECT object_key FROM media WHERE kind='image' AND mime_type<>'image/gif' ORDER BY id DESC").all();
    const keys = (rows.results || []).map(row => row.object_key).filter(Boolean);
    // Pictures that every visitor sees (logo, homepage, day covers) go first.
    const shown = await env.DB.prepare("SELECT value AS k FROM settings WHERE key LIKE '%\\_key' ESCAPE '\\' UNION SELECT cover_key FROM days").all();
    const first = new Set((shown.results || []).map(row => row.k));
    const missing = keys.filter(key => !ready.has(key));
    return json({ total: keys.length, missing: [...missing.filter(key => first.has(key)), ...missing.filter(key => !first.has(key))] });
  }

  if (request.method === 'PUT') {
    const url = new URL(request.url), key = clean(url.searchParams.get('key'), 900), width = integer(url.searchParams.get('w'));
    const type = clean(request.headers.get('content-type'), 60).split(';')[0];
    if (!THUMB_WIDTHS.includes(width) || !TYPES.includes(type)) return json({ error: 'invalid_thumbnail' }, 400);
    const item = await env.DB.prepare("SELECT id FROM media WHERE object_key=? AND kind='image'").bind(key).first();
    if (!item) return json({ error: 'not_found' }, 404);
    const body = await request.arrayBuffer();
    if (!body.byteLength || body.byteLength > MAX_BYTES) return json({ error: 'invalid_size' }, 413);
    await env.MEDIA.put(thumbKey(key, width), body, { httpMetadata: { contentType: type } });
    if (width === Math.max(...THUMB_WIDTHS)) await audit(env, 'create_thumbnail', 'media', String(item.id));
    return json({ ok: true });
  }

  return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET, PUT' });
}
