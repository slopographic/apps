// Year planners for a wall: 'planner' puts the months in columns with a line per date and the holiday names beside it;
// 'linear' puts a month on each row, lined up by weekday, so a week reads across every month. Pure; also module.exports.
// window.CalPlanner:  columns(ctx) -> pages        linear(ctx) -> pages
(function (root, factory) {
  const need = (global, file) => root[global] || (typeof require === 'function' ? require(file) : null);
  const api = factory(need('SlopDates', '../../../shared/calendar/grid.js'), need('CalLayout', './common.js'));
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.CalPlanner = api;
})(typeof window !== 'undefined' ? window : globalThis, function (D, L) {
  'use strict';

  function head(page, ctx, months) {
    const { area, unit } = ctx;
    const h = Math.min(area.h * 0.09, unit * 9);
    L.dress(page, ctx, months[0].m);
    L.heading(page, ctx, area.x + area.w / 2, area.y + h * 0.72, L.title(ctx, months), h * 0.7, { align: 'center', max: area.w });
    return h;
  }
  const chunks = (list, n) => { const out = []; for (let i = 0; i < list.length; i += n) out.push(list.slice(i, i + n)); return out; };

  function columnPage(ctx, months, index) {
    const { area, unit, colors, font, design } = ctx;
    const page = L.newPage(ctx);
    const headH = head(page, ctx, months), nameH = Math.max(4, unit * 3.6);
    const grid = { x: area.x, y: area.y + headH + nameH, w: area.w, h: area.h - headH - nameH };
    const cw = grid.w / months.length, rh = grid.h / 31, sw = Math.max(0.1, unit * 0.08);
    const size = Math.min(rh * 0.9, cw * 0.2, (Math.min(rh * 0.62, cw * 0.11) * design.numberSize) / 100);
    months.forEach(({ y, m }, c) => {
      const x = L.column(ctx, grid, c, months.length);
      page.text(x + cw / 2, grid.y - nameH * 0.3, ctx.monthName(y, m, cw > 22 ? 'long' : 'short'), { font, size: nameH * 0.55, bold: true, fill: colors.accent, align: 'center', max: cw });
      for (let d = 1; d <= D.daysIn(y, m); d++) {
        const k = D.key(y, m, d), top = grid.y + (d - 1) * rh, info = ctx.day(k), dow = D.weekday(k);
        if (ctx.weekend.includes(dow) || (info && info.off)) page.rect(x, top, cw, rh, { fill: colors.tint });
        const start = ctx.rtl ? x + cw - unit * 0.5 : x + unit * 0.5, align = ctx.rtl ? 'right' : 'left', dir = ctx.rtl ? -1 : 1;
        const base = top + rh * 0.5 + size * 0.36, numberW = size * 1.5;
        page.text(start, base, ctx.number(d), { font, size, bold: true, fill: L.numberColor(ctx, k), align });
        page.text(start + dir * numberW, base, ctx.weekdayName(dow, 'narrow'), { font, size: size * 0.85, fill: colors.muted, align });
        let used = numberW + size * 1.3;
        if (design.weekNums !== 'off' && dow === ctx.weekStart) {
          page.text(ctx.rtl ? x + unit * 0.4 : x + cw - unit * 0.4, top + size * 0.8, ctx.number(ctx.weekNumber(k)), { font, size: size * 0.62, fill: colors.muted, align: ctx.rtl ? 'left' : 'right' });
        }
        if (info && info.moon != null) { L.moon(page, ctx, start + dir * (used + size * 0.3), top + rh / 2, size * 0.3, info.moon); used += size * 0.9; }
        // a trip over several days is a stripe down its days, named where it starts and at the top of a month
        const runs = info ? info.list.filter((e) => e.run) : [], words = info ? info.list.filter((e) => !e.run || e.run.first === k || d === 1) : [];
        runs.slice(0, 3).forEach((e, i) => page.rect(ctx.rtl ? x + sw + i * unit * 0.7 : x + cw - sw - (i + 1) * unit * 0.7, top, unit * 0.5, rh, { fill: L.color(ctx, e) }));
        if (words.length) {
          page.text(start + dir * used, base, words.map((e) => e.text).join(', '), { font, size: size * 0.78, fill: L.color(ctx, words[0]), align, max: cw - used - unit - Math.min(3, runs.length) * unit * 0.7 });
        }
        page.line(x, top + rh, x + cw, top + rh, { stroke: colors.line, sw });
      }
      page.line(x, grid.y, x, grid.y + grid.h, { stroke: colors.line, sw });
    });
    page.line(grid.x + grid.w, grid.y, grid.x + grid.w, grid.y + grid.h, { stroke: colors.line, sw });
    page.line(grid.x, grid.y, grid.x + grid.w, grid.y, { stroke: colors.line, sw });
    return { page, label: L.title(ctx, months), month: index };
  }

  function linearPage(ctx, months, index) {
    const { area, unit, colors, font, design } = ctx;
    const page = L.newPage(ctx);
    const headH = head(page, ctx, months), dayH = Math.max(3.5, unit * 2.8), nameW = Math.max(10, area.w * 0.07);
    const COLS = 37;   // 31 days can start on any of 7 weekdays
    const listH = design.legend ? area.h * 0.2 : 0;
    const grid = { x: ctx.rtl ? area.x : area.x + nameW, y: area.y + headH + dayH, w: area.w - nameW, h: area.h - headH - dayH - listH };
    const cw = grid.w / COLS, rh = grid.h / Math.max(months.length, 1), sw = Math.max(0.1, unit * 0.08);
    const size = Math.min(rh * 0.7, cw * 0.8, ((Math.min(cw * 0.52, rh * 0.34)) * design.numberSize) / 100);
    for (let c = 0; c < COLS; c++) {
      const dow = (ctx.weekStart + c) % 7, x = L.column(ctx, grid, c, COLS);
      if (ctx.weekend.includes(dow)) page.rect(x, grid.y, cw, grid.h, { fill: colors.tint });
      page.text(x + cw / 2, grid.y - dayH * 0.3, ctx.weekdayName(dow, 'narrow'), { font, size: Math.min(cw * 0.55, dayH * 0.6), bold: true, fill: ctx.redDays.includes(dow) ? colors.off : colors.ink, align: 'center' });
    }
    const rows = L.listed(ctx, months);
    months.forEach(({ y, m }, r) => {
      const top = grid.y + r * rh, lead = (D.weekday(D.key(y, m, 1)) - ctx.weekStart + 7) % 7;
      page.text(ctx.rtl ? area.x + area.w : area.x, top + rh / 2 + unit, ctx.monthName(y, m, 'short'), { font, size: Math.min(nameW * 0.26, rh * 0.45), bold: true, fill: colors.accent, align: ctx.rtl ? 'right' : 'left', max: nameW });
      for (let d = 1; d <= D.daysIn(y, m); d++) {
        const k = D.key(y, m, d), x = L.column(ctx, grid, lead + d - 1, COLS), info = ctx.day(k);
        if (info && info.off) page.rect(x + sw, top + sw, cw - 2 * sw, rh - 2 * sw, { fill: colors.off + '' , r: Math.min(cw, rh) * 0.15 });
        page.text(x + cw / 2, top + size * 1.25, ctx.number(d), { font, size, bold: L.isRed(ctx, k), fill: info && info.off ? colors.paper : L.numberColor(ctx, k), align: 'center' });
        if (info && info.moon != null) L.moon(page, ctx, x + cw / 2, top + rh - size * 0.75, size * 0.34, info.moon);
        const mine = info && info.list.find((e) => e.kind !== 'public');
        if (mine) page.circle(x + cw / 2, top + size * 1.85, size * 0.2, { fill: L.color(ctx, mine) });
      }
    });
    for (let r = 0; r <= months.length; r++) page.line(area.x, grid.y + r * rh, area.x + area.w, grid.y + r * rh, { stroke: colors.line, sw });
    if (listH && rows.length) {
      const fs = Math.max(1.4, unit * 1.2), lineH = fs * 1.32, cols = Math.max(1, Math.floor(area.w / 48)), cwl = area.w / cols;
      const perCol = Math.max(1, Math.floor((listH - unit * 2) / lineH));
      rows.slice(0, perCol * cols).forEach((row, i) => {
        const x0 = L.column(ctx, area, Math.floor(i / perCol), cols);
        page.text(ctx.rtl ? x0 + cwl : x0, grid.y + grid.h + unit * 2 + (i % perCol) * lineH + fs * 0.5, L.when(ctx, row) + '  ' + row.mark.text,
          { font, size: fs, fill: L.color(ctx, row.mark), align: ctx.rtl ? 'right' : 'left', max: cwl - unit });
      });
    }
    return { page, label: L.title(ctx, months), month: index };
  }

  const columns = (ctx) => chunks(ctx.months, ctx.design.perPage || 12).map((months, i) => columnPage(ctx, months, i));
  const linear = (ctx) => chunks(ctx.months, 12).map((months, i) => linearPage(ctx, months, i));
  return { columns, linear };
});
