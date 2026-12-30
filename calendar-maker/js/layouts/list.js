// The list calendar (the family calendar on the kitchen wall): a month to a page, a line for every day with its date,
// weekday, holidays and moon down one side (either one), and columns beside them, one for each person, meal or habit. The month can
// run in one block or as two halves side by side. An own date written "Alva: dentist" lands in the column named Alva.
// Pure; also module.exports. window.CalList:  pages(ctx) -> [{ page, label }]
(function (root, factory) {
  const need = (global, file) => root[global] || (typeof require === 'function' ? require(file) : null);
  const api = factory(need('SlopDates', '../../../shared/calendar/grid.js'), need('CalLayout', './common.js'), need('SlopArt', '../../../shared/pagedraw/art/art.js'));
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.CalList = api;
})(typeof window !== 'undefined' ? window : globalThis, function (D, L, Art) {
  'use strict';
  const WEEK = { sv: 'v', nb: 'u', da: 'u', de: 'KW', nl: 'wk', fi: 'vk', fr: 'S', es: 'S', pt: 'S', it: 'S', pl: 'T' };

  /** The day's entries split into the ones for a named column and the ones beside the date. */
  function sort(info, columns) {
    const beside = [], inColumn = new Map();
    for (const mark of info ? info.list : []) {
      const m = mark.kind === 'own' ? /^([^:]{1,24}):\s*(.+)$/.exec(mark.text) : null;
      const at = m ? columns.findIndex((c) => c && c.toLocaleLowerCase() === m[1].trim().toLocaleLowerCase()) : -1;
      if (at < 0) beside.push(mark);
      else { if (!inColumn.has(at)) inColumn.set(at, []); inColumn.get(at).push(Object.assign({}, mark, { text: m[2] })); }
    }
    return { beside, inColumn };
  }

  /** One block of days: its heading line with the column names, and a line a day. rows: lines to make room for. */
  function table(page, ctx, box, y, m, first, last, rows) {
    const { colors, font, unit, design } = ctx;
    const columns = design.columns.length ? design.columns : [''];
    const headH = columns.some(Boolean) ? Math.max(4.5, unit * 3.8) : Math.max(4, unit * 3);
    const usual = Math.min(box.w * 0.62, Math.max(box.w * (columns.length > 5 ? 0.26 : 0.32), unit * 27));
    const dateW = Math.min(box.w * 0.78, Math.max(box.w * 0.14, (usual * design.dateSize) / 100));
    const sizes = columns.map((c, i) => design.colSizes[i] || 100), all = sizes.reduce((a, b) => a + b, 0);
    const widths = sizes.map((v) => ((box.w - dateW) * v) / all), rh = (box.h - headH) / rows, sw = Math.max(0.12, unit * 0.09);
    const onRight = (design.dateSide === 'end') !== !!ctx.rtl;   // the date column's side; 'start' is where reading starts
    const colsX = onRight ? box.x : box.x + dateW, dateX = onRight ? box.x + box.w - dateW : box.x;
    const colX = (i) => colsX + widths.slice(ctx.rtl ? i + 1 : 0, ctx.rtl ? columns.length : i).reduce((a, b) => a + b, 0);
    const start = ctx.rtl ? 'right' : 'left', end = ctx.rtl ? 'left' : 'right', dir = ctx.rtl ? -1 : 1;
    const number = Math.min(rh * 0.72, dateW * 0.2, unit * 4.6);
    const small = Math.max(1.3, Math.min(rh * 0.3, unit * 1.75, dateW * 0.07));
    const bottom = box.y + headH + rh * (last - first + 1);

    columns.forEach((name, i) => page.text(colX(i) + widths[i] / 2, box.y + headH * 0.68, name, { font, size: Math.min(headH * 0.56, widths[i] * 0.2), bold: true, fill: colors.accent, align: 'center', max: widths[i] * 0.94 }));
    for (let d = first; d <= last; d++) {
      const k = D.key(y, m, d), info = ctx.day(k), dow = D.weekday(k), top = box.y + headH + (d - first) * rh;
      const off = (info && info.off) || (design.redWeekend && dow === 0);
      if (off || ctx.weekend.includes(dow)) page.rect(box.x, top, box.w, rh, { fill: colors.tint });
      const { beside, inColumn } = sort(info, columns);
      const nx = ctx.rtl ? dateX + dateW - unit * 0.8 : dateX + unit * 0.8;
      page.text(nx + dir * number * 1.15, top + rh * 0.5 + number * 0.36, ctx.number(d), { font, size: number, bold: !!off, fill: L.numberColor(ctx, k), align: end });
      const tx = nx + dir * number * 1.45, room = dateW - number * 1.45 - unit * 3.2;
      const day = ctx.weekdayName(dow, dateW > unit * 26 ? 'long' : 'short');
      const names = beside.map((x) => x.text).join(', ');
      const two = rh >= small * 2.3;   // the weekday over the names; on a low line they share it
      if (two) {
        page.text(tx, top + small * 1.05, day, { font, size: small, fill: off ? colors.off : colors.muted, align: start, max: room });
        const fine = small * 0.92;
        if (names) page.wrap(names, { font, size: fine }, room + unit * 1.6, Math.max(1, Math.floor((rh - small * 1.3) / (fine * 1.1)))).forEach((line, i) => {
          page.text(tx, top + small * 2.15 + i * fine * 1.1, line, { font, size: fine, fill: L.color(ctx, beside[0]), align: start });
        });
      } else {
        page.text(tx, top + rh * 0.5 + small * 0.36, names ? ctx.weekdayName(dow, 'short') + '  ' + names : day, { font, size: small, fill: names ? L.color(ctx, beside[0]) : colors.muted, align: start, max: room });
      }
      const corner = ctx.rtl ? dateX + unit * 1.6 : dateX + dateW - unit * 1.6;
      if (info && info.moon != null) L.moon(page, ctx, corner, top + rh / 2, Math.min(rh * 0.2, unit * 0.9), info.moon);
      const second = ctx.env.second ? ctx.env.second(k) : '';
      if (second && two) page.text(ctx.rtl ? dateX + unit * 0.5 : dateX + dateW - unit * 0.5, top + small * 1.05, second, { font, size: small * 0.85, fill: colors.muted, align: end, max: dateW * 0.2 });
      if (design.weekNums !== 'off' && dow === ctx.weekStart) {
        const tag = (WEEK[ctx.lang.split('-')[0]] || 'W') + ' ' + ctx.number(ctx.weekNumber(k));
        page.text(ctx.rtl ? colX(0) + widths[0] - unit * 0.4 : colX(0) + unit * 0.4, top + small * 0.95, tag, { font, size: small * 0.8, fill: colors.muted, align: start });
      }
      columns.forEach((name, i) => {
        const x = colX(i), cw = widths[i], mine = inColumn.get(i);
        if (mine) page.text(x + cw / 2, top + rh * 0.5 + small * 0.4, mine.map((e) => e.text).join(', '), { font, size: Math.min(rh * 0.5, unit * 2), fill: L.color(ctx, mine[0]), align: 'center', max: cw - unit });
        else if (design.boxes) {
          const side = Math.min(rh * 0.55, cw * 0.4, unit * 2.6);
          page.rect(x + cw / 2 - side / 2, top + rh / 2 - side / 2, side, side, { stroke: colors.muted, sw: sw, r: side * 0.18 });
        }
      });
      if (dow === ctx.weekStart && d > first) page.line(box.x, top, box.x + box.w, top, { stroke: colors.muted, sw: sw * 1.6 });
      else page.line(box.x, top, box.x + box.w, top, { stroke: colors.line, sw });
    }
    page.line(box.x, box.y + headH, box.x + box.w, box.y + headH, { stroke: colors.muted, sw: sw * 1.6 });
    page.line(box.x, bottom, box.x + box.w, bottom, { stroke: colors.muted, sw });
    for (let i = 0; i < columns.length; i++) for (const x of [colX(i), colX(i) + widths[i]]) page.line(x, box.y, x, bottom, { stroke: colors.line, sw });
    page.rect(box.x, box.y, box.w, bottom - box.y, { stroke: colors.line, sw });
  }

  function one(ctx, { y, m }, index) {
    const { design, paper, area, unit, margin } = ctx, b = design.bleed;
    const page = L.newPage(ctx);
    L.dress(page, ctx, m);
    let box = { x: area.x, y: area.y, w: area.w, h: area.h - (ctx.corners ? Math.min(paper.w, paper.h) * 0.07 : 0) };   // clear of the corner sprig
    // the picture runs along the bottom (a photo may be put on top instead)
    const tall = paper.h > paper.w;
    const share = ((design.photo === 'top' ? 0.24 : tall ? 0.2 : 0.18) * design.picture) / 100;
    const at = design.photo === 'top' ? { x: -b, y: -b, w: paper.w + 2 * b, h: paper.h * share + b }
      : { x: -b, y: paper.h * (1 - share), w: paper.w + 2 * b, h: paper.h * share + b };
    const ref = design.photo !== 'none' && ctx.env.photo ? ctx.env.photo(index, at.w, at.h) : null;
    const drawn = !ref && !!design.art && design.artPlace === 'banner';
    if (ref || drawn) {
      if (ref) page.image(at.x, at.y, at.w, at.h, ref);
      else Art.draw(page, design.art, at, { month: m, seed: design.year + design.seed * 101 });
      box = design.photo === 'top' ? { x: area.x, y: paper.h * share + margin * 0.5, w: area.w, h: paper.h * (1 - share) - margin * 1.5 }
        : { x: area.x, y: area.y, w: area.w, h: paper.h * (1 - share) - area.y - margin * 0.4 };
    }
    const headH = Math.min(box.h * 0.09, unit * 9);
    const name = ctx.monthName(y, m) + ' ' + ctx.number(y);
    if (design.header === 'centered') L.heading(page, ctx, box.x + box.w / 2, box.y + headH * 0.72, name, headH * 0.66, { align: 'center', max: box.w });
    else L.heading(page, ctx, ctx.rtl ? box.x + box.w : box.x, box.y + headH * 0.72, name, headH * 0.66, { align: ctx.rtl ? 'right' : 'left', max: box.w });
    if (design.title) page.text(ctx.rtl ? box.x : box.x + box.w, box.y + headH * 0.72, design.title, { font: ctx.font, size: headH * 0.26, fill: ctx.colors.muted, align: ctx.rtl ? 'left' : 'right', max: box.w * 0.28 });
    const grid = { x: box.x, y: box.y + headH + unit * 0.6, w: box.w, h: box.h - headH - unit * 0.6 };
    const days = D.daysIn(y, m);
    if (design.halves) {   // 1 to 16 and 17 to the end, side by side
      const gap = unit * 2, w = (grid.w - gap) / 2;
      table(page, ctx, { x: ctx.rtl ? grid.x + w + gap : grid.x, y: grid.y, w, h: grid.h }, y, m, 1, 16, 16);
      table(page, ctx, { x: ctx.rtl ? grid.x : grid.x + w + gap, y: grid.y, w, h: grid.h }, y, m, 17, days, 16);
    } else table(page, ctx, grid, y, m, 1, days, 31);   // every month the same line height
    return { page, label: name, month: index };
  }

  const pages = (ctx) => ctx.months.map((v, i) => one(ctx, v, i));
  return { pages, sort };
});
