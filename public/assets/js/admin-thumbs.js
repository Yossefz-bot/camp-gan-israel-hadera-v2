/*
 * V28 — light copies of uploaded pictures.
 * The browser shrinks each picture and stores two copies next to the original.
 * Originals are never changed or deleted.
 */
(() => {
  const WIDTHS = [640, 1600];
  const urlOf = key => `/api/media/${key.split('/').map(encodeURIComponent).join('/')}`;
  const toBlob = (canvas, type, quality) => new Promise(resolve => canvas.toBlob(resolve, type, quality));

  async function encode(bitmap, width, original) {
    const scale = Math.min(1, width / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const webp = await toBlob(canvas, 'image/webp', .8);
    if (webp?.type === 'image/webp') return webp;
    // Safari cannot write WebP: keep transparency for PNG, otherwise use JPEG.
    return /png|webp|avif/.test(original) ? toBlob(canvas, 'image/png') : toBlob(canvas, 'image/jpeg', .82);
  }

  async function create(key, source) {
    const blob = source || await fetch(urlOf(key)).then(r => { if (!r.ok) throw new Error('התמונה לא נטענה'); return r.blob(); });
    if (blob.type === 'image/gif') return;
    const bitmap = await createImageBitmap(blob, { imageOrientation:'from-image' });
    try {
      for (const width of WIDTHS) {
        const body = await encode(bitmap, width, blob.type);
        await api(`/api/admin/thumbs?w=${width}&key=${encodeURIComponent(key)}`, { method:'PUT', body, headers:{ 'content-type':body.type } });
      }
    } finally { bitmap.close?.(); }
  }

  async function runAll() {
    const button = document.querySelector('#optimize-images'), status = document.querySelector('#optimize-status');
    button.disabled = true;
    try {
      const { missing = [] } = await api('/api/admin/thumbs');
      if (!missing.length) { status.textContent = '✓ כל התמונות כבר מותאמות'; return; }
      let done = 0, failed = 0;
      for (const key of missing) {
        status.textContent = `מכין תמונה ${done + failed + 1} מתוך ${missing.length}… אפשר להמשיך לעבוד, רק לא לסגור את החלון`;
        try { await create(key); done += 1; } catch (error) { failed += 1; console.warn('thumbnail failed', key, error); }
      }
      status.textContent = `✓ הוכנו ${done} תמונות${failed ? `, ${failed} לא הצליחו וימשיכו להיטען במקור` : ''}`;
    } catch (error) { status.textContent = error.message; }
    finally { button.disabled = false; }
  }

  window.CampThumbs = { create };
  document.addEventListener('DOMContentLoaded', () => document.querySelector('#optimize-images')?.addEventListener('click', runAll));
})();
