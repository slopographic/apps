// A whole year on one page: small months in as many columns as suit the paper (a poster, a wallet card, a bookmark), with
// the holidays listed underneath when there is room. Pure; also module.exports. window.CalYear:  pages(ctx) -> [{ page, label }]
(function (root, factory) {
  const need = (global, file) => root[global] || (typeof require === 'function' ? require(file) : null);
  const api = factory(need('SlopDates', '../../../shared/calendar/grid.js'), need('CalLayout', './common.js'), need('SlopArt', '../../../shared/pagedraw/art/art.js'));
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.CalYear = api;
})(typeof window !== 'undefined' ? window : globalThis, function (D, L, Art) {
  'use strict';

  /** The number of columns that makes the small months largest. */
  function columns(count, w, h) {
    let best = 1, score = 0;
    for (let c = 1; c <= count; c++) {
      const s = Math.min(w / c / 7.6, h / Math.ceil(count / c) / 8.4);
      if (s > score + 1e-9) { score = s; best = c; }
    }
    return best;
  }

  /** Public holidays and the person's own dates of the months shown, one row per name and day. */
  function listed(ctx, months) {
    const rows = [];
    for (const { y, m } of months) {
      for (let d = 1; d <= D.daysIn(y, m); d++) {
        const k = D.key(y, m, d), info = ctx.day(k);
        if (info) for (const mark of info.list) if (mark.kind === 'public' || mark.kind === 'own' || mark.kind === 'faith') rows.push({ k, mark });
      }
    }
    return rows;
  }

  function one(ctx, months, index) {
    const { area, unit, colors, font, design } = ctx;
    const page = L.newPage(ctx);
    let box = area;
    L.dress(page, ctx, months[0].m);
    const drawn = !!design.art && design.artPlace === 'banner';
    if (design.photo === 'top' || drawn) {
      const share = ((ctx.paper.w > ctx.paper.h ? 0.24 : 0.27) * design.picture) / 100;
      const at = { x: -design.bleed, y: -design.bleed, w: ctx.paper.w + 2 * design.bleed, h: ctx.paper.h * share + design.bleed };
      const ref = design.photo === 'top' && ctx.env.photo ? ctx.env.photo(index, at.w, at.h) : null;
      if (ref) page.image(at.x, at.y, at.w, at.h, ref);
      else if (drawn) Art.draw(page, design.art, at, { month: months[0].m === 1 ? 6 : months[0].m, seed: design.year + design.seed * 101 + index });
      if (ref || drawn) box = { x: area.x, y: ctx.paper.h * share + ctx.margin * 0.4, w: area.w, h: ctx.paper.h * (1 - share) - ctx.margin * 1.4 };
    }
    const headH = Math.min(box.h * 0.1, unit * 11);
    L.heading(page, ctx, box.x + box.w / 2, box.y + headH * 0.72, L.title(ctx, months), headH * 0.7, { align: 'center', max: box.w });
    const rows = design.legend && Math.min(ctx.paper.w, ctx.paper.h) >= 140 && ctx.paper.w / ctx.paper.h > 0.45 ? listed(ctx, months) : [];
    const size = Math.max(1.5, unit * 1.25), lineH = size * 1.32;
    const listCols = Math.max(1, Math.floor(box.w / 48));
    const legendH = rows.length ? Math.min(box.h * 0.26, Math.ceil(rows.length / listCols) * lineH + unit * 2) : 0;
    const gridY = box.y + headH + unit, gridH = box.y + box.h - gridY - legendH;
    const cols = columns(months.length, box.w, gridH), lines = Math.ceil(months.length / cols);
    const gapX = box.w * 0.035, gapY = gridH * 0.02;
    const w = (box.w - gapX * (cols - 1)) / cols, h = (gridH - gapY * (lines - 1)) / lines;
    months.forEach(({ y, m }, i) => {
      const c = i % cols, r = Math.floor(i / cols);
      const x = ctx.rtl ? box.x + box.w - (c + 1) * w - c * gapX : box.x + c * (w + gapX);
      L.mini(page, ctx, { x, y: gridY + r * (h + gapY), w, h }, y, m, { year: months[0].y !== months[months.length - 1].y });
    });
    if (legendH) {
      const perCol = Math.max(1, Math.floor((legendH - unit) / lineH)), cw = box.w / listCols;
      rows.slice(0, perCol * listCols).forEach((row, i) => {
        const x0 = L.column(ctx, box, Math.floor(i / perCol), listCols);
        page.text(ctx.rtl ? x0 + cw : x0, gridY + gridH + unit + (i % perCol) * lineH + size, ctx.dayMonth(row.k) + '  ' + row.mark.text,
          { font, size, fill: L.color(ctx, row.mark), align: ctx.rtl ? 'right' : 'left', max: cw - unit });
      });
    }
    return { page, label: L.title(ctx, months), month: index };
  }

  /** At most twelve months to a page. */
  function pages(ctx) {
    const out = [];
    for (let i = 0; i < ctx.months.length; i += 12) out.push(one(ctx, ctx.months.slice(i, i + 12), out.length));
    return out;
  }
  return { pages, columns };
});
