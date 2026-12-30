/* Slop Calendar Maker: the settings kept in the address, after the #, so a bookmark or a sent link brings them back and
 * the browser's Back and Forward step through the changes. What a person types (title, column names, own names, own
 * dates) stays out of the address: it is kept by this browser and in the design file. Pure parts also module.exports.
 *   window.CalUrl: pack(design) -> '#c=…' | ''    unpack(hash, design) -> patch | null    start(app) */
(function (root, factory) {
  const need = (global, file) => root[global] || (typeof require === 'function' ? require(file) : null);
  const api = factory(need('CalDesign', '../core/design.js'));
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.CalUrl = api;
})(typeof window !== 'undefined' ? window : globalThis, function (D) {
  'use strict';
  const TYPED = ['v', 'title', 'renames', 'events', 'columns'];
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  function pack(design) {
    const usual = D.defaults(), out = {};
    for (const key of Object.keys(usual)) if (!TYPED.includes(key) && !same(design[key], usual[key])) out[key] = design[key];
    if (design.columns.length !== usual.columns.length) out.n = design.columns.length;
    return Object.keys(out).length ? '#c=' + encodeURIComponent(JSON.stringify(out)) : '';
  }

  /** Every setting the address speaks for: the ones it names, and the usual value of the rest. */
  function unpack(hash, design) {
    const m = /^#c=(.*)$/.exec(hash || '');
    let kept = {};
    if (m) { try { kept = JSON.parse(decodeURIComponent(m[1])); } catch (e) { return null; } } else if (hash && hash !== '#') return null;
    if (!kept || typeof kept !== 'object') return null;
    const usual = D.defaults(), patch = {};
    for (const key of Object.keys(usual)) if (!TYPED.includes(key)) patch[key] = key in kept ? kept[key] : usual[key];
    const n = Math.min(8, Math.max(1, Number(kept.n) || usual.columns.length));
    patch.columns = Array.from({ length: n }, (_, i) => design.columns[i] || '');
    return patch;
  }

  function start(app, win = window) {
    let pushed = 0, reading = false;
    const address = (hash) => win.location.pathname + win.location.search + hash;
    const read = () => {
      const patch = unpack(win.location.hash, app.design);
      if (!patch) return;
      reading = true;
      try { app.set(patch, { undo: false }); } finally { reading = false; }
    };
    const write = (push) => {
      const hash = pack(app.design);
      if (hash === win.location.hash) return;
      const now = Date.now(), add = push && now - pushed > 800;   // quick changes in a row are one step back
      if (push) pushed = now;
      try { win.history[add ? 'pushState' : 'replaceState'](win.history.state, '', address(hash)); } catch (e) { /* blocked: no link */ }
    };
    if (/^#c=/.test(win.location.hash)) read();
    write(false);
    app.on((what) => { if (what === 'design' && !reading) write(true); });
    win.addEventListener('popstate', read);
  }

  return { pack, unpack, start };
});
