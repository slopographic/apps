/* Slop Calendar Maker: the design being made, its pictures and its watermark, with undo and an autosave in this browser
 * (shared/session). Everything else reads CalApp.design and listens with CalApp.on; changes go through CalApp.set.
 * Classic script. window.CalApp (extended by the other app/*.js):
 *   design, watermark { on, spec }, photos [ { blob, url, image } | undefined ] (one slot per month of the calendar)
 *   set(patch, { undo = true }) -> design      undo() -> bool      canUndo()      reset()
 *   on(fn(what)) -> off      what: 'design' | 'photos' | 'watermark'          restore() -> Promise
 *   setPhoto(index, blob | null) -> Promise    addPhotos(blobs) -> Promise<number>      setWatermark(patch) */
(function (g) {
  'use strict';
  const D = g.CalDesign, APP = 'calendar-maker', MAX_PHOTOS = 24;
  const listeners = new Set(), history = [];
  const app = (g.CalApp = { design: D.defaults(), watermark: { on: false, spec: null }, photos: [] });
  const emit = (what) => { for (const fn of [...listeners]) fn(what); };

  let saver = null, photoSaver = null;
  const autosave = () => { if (saver) saver.touch(); };
  const savePhotos = () => { if (photoSaver) photoSaver.touch(); };

  app.on = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
  app.canUndo = () => history.length > 0;
  app.set = (patch, opts = {}) => {
    const next = D.normalize(Object.assign({}, app.design, patch));
    if (JSON.stringify(next) === JSON.stringify(app.design)) return app.design;
    if (opts.undo !== false) { history.push(app.design); if (history.length > 100) history.shift(); }
    app.design = next;
    autosave();
    emit('design');
    return next;
  };
  app.undo = () => {
    const last = history.pop();
    if (!last) return false;
    app.design = last;
    autosave();
    emit('design');
    return true;
  };

  const isHeic = (blob) => /image\/hei[cf]/.test(blob.type || '') || /\.(heic|heif)$/i.test(blob.name || '');
  /** An iPhone photo this browser cannot read, through the site's HEIC decoder (asks before its first download). */
  async function fromHeic(blob) {
    if (!g.SlopHeicEngine) {
      await new Promise((res, rej) => { const s = document.createElement('script'); s.src = '../shared/heic/engine.js'; s.onload = res; s.onerror = () => rej(new Error('Could not load the HEIC decoder')); document.head.append(s); });
    }
    const r = await g.SlopHeicEngine.decode(new Uint8Array(await blob.arrayBuffer()), { ask: true });
    const c = document.createElement('canvas');
    c.width = r.width; c.height = r.height;
    c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(r.data), r.width, r.height), 0, 0);
    return new Promise((res) => c.toBlob(res, 'image/jpeg', 0.92));
  }
  /** A picture is decoded once; one that cannot be is refused (null). */
  async function read(blob) {
    const url = URL.createObjectURL(blob);
    const image = new Image();
    image.src = url;
    try { await image.decode(); } catch (e) { URL.revokeObjectURL(url); return null; }
    return { blob, url, image };
  }
  async function prepare(blob) {
    const made = await read(blob);
    if (made || !isHeic(blob)) return made;
    try { return await read(await fromHeic(blob)); } catch (e) { console.warn(e); return null; }
  }
  const drop = (i) => { const old = app.photos[i]; if (old) URL.revokeObjectURL(old.url); delete app.photos[i]; };
  app.setPhoto = async (index, blob) => {
    if (index < 0 || index >= MAX_PHOTOS) return false;
    const next = blob ? await prepare(blob) : null;
    if (blob && !next) return false;
    drop(index);
    if (next) app.photos[index] = next;
    savePhotos();
    emit('photos');
    return true;
  };
  /** Into the empty months in order. */
  app.addPhotos = async (blobs) => {
    let added = 0;
    for (const blob of blobs) {
      let i = 0;
      while (app.photos[i]) i++;
      if (i >= Math.min(MAX_PHOTOS, app.design.count)) break;
      if (await app.setPhoto(i, blob)) added++;
    }
    return added;
  };

  app.clearPhotos = () => {
    app.photos.forEach((p, i) => drop(i));
    app.photos = [];
    savePhotos();
    emit('photos');
  };

  app.setWatermark = (patch) => {
    app.watermark = Object.assign({}, app.watermark, patch);
    autosave();
    emit('watermark');
  };

  app.reset = () => {
    history.push(app.design);
    app.design = D.defaults();
    app.photos.forEach((p, i) => drop(i));
    app.photos = [];
    app.watermark = { on: false, spec: app.watermark.spec };
    autosave();
    savePhotos();
    emit('design');
    emit('photos');
    emit('watermark');
  };

  /** Resolves true when a design was kept from before. */
  app.restore = async () => {
    const S = g.SlopSession;
    if (!S) return false;
    const [kept, photos] = await Promise.all([S.load(APP, 'design', null), S.load(APP, 'photos', null)]);
    if (kept && kept.design) app.design = D.normalize(kept.design);
    if (kept && kept.watermark) app.watermark = { on: !!kept.watermark.on, spec: kept.watermark.spec || null };
    if (Array.isArray(photos)) {
      await Promise.all(photos.slice(0, MAX_PHOTOS).map(async (blob, i) => { if (blob instanceof Blob) { const p = await prepare(blob); if (p) app.photos[i] = p; } }));
    }
    saver = S.autosave(APP, 'design', () => ({ design: app.design, watermark: app.watermark }), { delay: 400 });
    photoSaver = S.autosave(APP, 'photos', () => Array.from(app.photos, (p) => (p ? p.blob : null)), { delay: 800 });
    return !!(kept && kept.design);
  };
})(window);
