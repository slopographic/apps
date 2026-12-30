/* Slop Calendar Maker: the gallery of ready-made looks. Each thumbnail is the person's own design with that look, its
 * first June (or first) page drawn by the same engine as the calendar, made one at a time when the browser is idle.
 *   CalApp.looks = { build() -> element, refresh() } */
(function (g) {
  'use strict';
  const app = g.CalApp, P = g.CalPresets, B = g.CalBuild;
  let grid = null, serial = 0, signature = '';
  const idle = () => new Promise((res) => (g.requestIdleCallback ? g.requestIdleCallback(() => res(), { timeout: 300 }) : setTimeout(res, 30))); // compat-ok: feature-detected, Safari takes the timeout

  function build() {
    const { el, t, bound } = app.fields;
    grid = el('div', { class: 'cm-looks', role: 'group', 'aria-label': t('calendar-maker.sec.style') }, P.LIST.map((look) => el('button', {
      type: 'button', class: 'cm-look', 'data-look': look.id, onclick: () => app.set(look.patch) },
      el('span', { class: 'cm-look-art' }), el('span', { class: 'cm-look-name' }, t('calendar-maker.style.' + look.id)))));
    signature = '';
    const surprise = el('button', { type: 'button', class: 'sui-btn cm-random', onclick: random }, t('calendar-maker.style.random'));
    bound(() => {
      const now = P.match(app.design);
      for (const b of grid.children) b.setAttribute('aria-pressed', String(b.dataset.look === now));
      refresh();
    });
    return el('div', { class: 'cm-looks-wrap' }, surprise, grid);
  }

  /** Another look than the one on now, with its drawing shuffled: one step of Undo. */
  function random() {
    const now = P.match(app.design), others = P.LIST.filter((l) => l.id !== now);
    app.set(Object.assign({}, others[Math.floor(Math.random() * others.length)].patch, { seed: 1 + Math.floor(Math.random() * 9999) }));
  }

  /** The thumbnails follow the paper, language and week, not the artwork settings they each bring themselves. */
  async function refresh() {
    const d = app.design, lang = app.lang();
    const next = JSON.stringify([d.paper, d.orient, d.year, lang, d.weekStart, d.countries]);
    if (next === signature || !grid) return;
    signature = next;
    const my = ++serial;
    await g.SlopPageFonts.ready(['humanist', 'serif', 'modern', 'display', 'script', 'hand', 'elegant', 'editorial']);
    for (const look of P.LIST) {
      await idle();
      if (my !== serial) return;
      const design = g.CalDesign.normalize(Object.assign({}, d, look.patch, { layout: 'month', start: 6, count: 1, sets: [], extras: [], events: [], photo: 'none', text: 'm' }));
      const [page] = B.pages(design, { lang, days: new Map(), measure: g.SlopPageFonts.measure });
      const holder = grid.querySelector(`[data-look="${look.id}"] .cm-look-art`);
      if (holder) { holder.style.aspectRatio = `${page.page.w} / ${page.page.h}`; holder.replaceChildren(g.SlopPageScreen.svg(page.page)); }
    }
  }

  app.looks = { build, refresh };
})(window);
