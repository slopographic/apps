// A week to a page, for a diary or a fridge: seven ruled day boxes with their holidays and own dates, and an eighth box
// with the month. Pure; also module.exports. window.CalWeek:  pages(ctx) -> [{ page, label }]
(function (root, factory) {
  const need = (global, file) => root[global] || (typeof require === 'function' ? require(file) : null);
  const api = factory(need('SlopDates', '../../../shared/calendar/grid.js'), need('CalLayout', './common.js'), need('SlopArt', '../../../shared/pagedraw/art/art.js'));
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.CalWeek = api;
})(typeof window !== 'undefined' ? window : globalThis, function (D, L, Art) {
  'use strict';

  function box(page, ctx, r, k) {
    const { unit, colors, font, design } = ctx;
    const info = ctx.day(k), pad = unit * 1.2, sw = Math.max(0.12, unit * 0.09);
    const left = ctx.rtl ? r.x + r.w - pad : r.x + pad, right = ctx.rtl ? r.x + pad : r.x + r.w - pad;
    const align = ctx.rtl ? 'right' : 'left', other = ctx.rtl ? 'left' : 'right';
    const headH = unit * 5;
    page.rect(r.x, r.y, r.w, r.h, { stroke: colors.line, sw });
    if (ctx.weekend.includes(D.weekday(k)) || (info && info.off)) page.rect(r.x, r.y, r.w, headH, { fill: colors.tint });
    page.text(left, r.y + headH * 0.7, ctx.weekdayName(D.weekday(k), 'long') + ' ' + ctx.dayMonth(k), { font, size: Math.min(headH * 0.8, (unit * 2.5 * ctx.design.numberSize) / 100), bold: true, fill: L.numberColor(ctx, k), align, max: r.w * 0.72 });
    const second = ctx.env.second ? ctx.env.second(k) : '';
    if (second) page.text(right, r.y + headH * 0.7, second, { font, size: unit * 1.7, fill: colors.muted, align: other, max: r.w * 0.22 });
    if (info && info.moon != null) L.moon(page, ctx, ctx.rtl ? r.x + pad + unit : r.x + r.w - pad - unit, r.y + headH + unit * 1.6, unit, info.moon);
    let y = r.y + headH + unit * 2.4;
    const size = unit * 1.9;
    for (const mark of info ? info.list : []) {
      for (const line of page.wrap(mark.text, { font, size }, r.w - pad * 2 - unit * 3, 2)) {
        if (y > r.y + r.h - unit) return;
        page.text(left, y, line, { font, size, fill: L.color(ctx, mark), italic: !!mark.approx, align });
        y += size * 1.25;
      }
    }
    const gap = Math.max(6, unit * 3.6);
    for (let ly = Math.max(y + gap * 0.4, r.y + headH + gap); ly < r.y + r.h - unit; ly += gap) page.line(r.x + pad, ly, r.x + r.w - pad, ly, { stroke: colors.line, sw: sw * 0.6, dash: design.theme === 'mono' ? undefined : [0.6, 0.8] });
  }

  function one(ctx, first, index) {
    const { area, unit, colors, font, design } = ctx;
    const page = L.newPage(ctx);
    const last = D.add(first, 6), mid = D.add(first, 3), { y, m } = D.parts(mid);
    const headH = unit * 9;
    const x = ctx.rtl ? area.x + area.w : area.x, align = ctx.rtl ? 'right' : 'left';
    L.dress(page, ctx, m);
    L.heading(page, ctx, x, area.y + unit * 5, ctx.monthName(y, m) + ' ' + ctx.number(y), unit * 4.6, { align, max: area.w * 0.75 });
    page.text(x, area.y + unit * 7.8, ctx.dayMonth(first) + ' – ' + ctx.dayMonth(last) + (design.title ? '  ·  ' + design.title : ''), { font, size: unit * 2, fill: colors.muted, align, max: area.w * 0.75 });
    const number = design.weekNums === 'us' ? D.usWeek(last) : D.isoWeek(D.add(first, (4 - D.weekday(first) + 7) % 7)).week;
    page.text(ctx.rtl ? area.x : area.x + area.w, area.y + unit * 6, '#' + ctx.number(number), { font, size: unit * 5, fill: colors.line, bold: true, align: ctx.rtl ? 'left' : 'right' });
    const wide = ctx.paper.w > ctx.paper.h;
    const cols = wide ? 4 : 2, rows = wide ? 2 : 4, gap = unit * 1.2;
    const gridY = area.y + headH, w = (area.w - gap * (cols - 1)) / cols, h = (area.y + area.h - gridY - gap * (rows - 1)) / rows;
    for (let i = 0; i < 8; i++) {
      const c = wide ? i % cols : Math.floor(i / rows), r = wide ? Math.floor(i / cols) : i % rows;
      const rect = { x: ctx.rtl ? area.x + area.w - (c + 1) * w - c * gap : area.x + c * (w + gap), y: gridY + r * (h + gap), w, h };
      if (i < 7) box(page, ctx, rect, D.add(first, i));
      else if (design.art && design.artPlace === 'banner') Art.draw(page, design.art, rect, { month: m, seed: design.year + design.seed * 101 + index });
      else L.mini(page, ctx, { x: rect.x + rect.w * 0.08, y: rect.y + rect.h * 0.04, w: rect.w * 0.84, h: Math.min(rect.h * 0.92, rect.w * 0.95) }, y, m);
    }
    return { page, label: '#' + ctx.number(number) + ' · ' + ctx.dayMonth(first), month: index };
  }

  /** Every week that has a day of the months asked for. */
  function pages(ctx) {
    const a = ctx.months[0], b = ctx.months[ctx.months.length - 1];
    const end = D.key(b.y, b.m, D.daysIn(b.y, b.m));
    const out = [];
    for (let k = D.weekStartOf(D.key(a.y, a.m, 1), ctx.weekStart); k <= end; k = D.add(k, 7)) out.push(one(ctx, k, out.length));
    return out;
  }
  return { pages };
});
