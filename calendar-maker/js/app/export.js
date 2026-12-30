/* Slop Calendar Maker: everything that goes out. The PDF (vector, with the watermark when it is on), pictures of the
 * pages, paper (the PDF through the site's print dialog, so it prints as it looks), the holidays as an .ics file, and the
 * design itself as a small file to open again. Classic script.
 *   CalApp.out = { pdf() -> Promise<{ blob, pages, missing }>, download(), print(), png(), ics(), saveDesign(),
 *                  openDesign(file), name(ext), openInItems(), busy() -> 0..1 | null } */
(function (g) {
  'use strict';
  const app = g.CalApp;
  const t = (k, v) => g.SlopI18n.t(k, v);
  const toast = (m, ms) => g.SlopUI.toast(m, ms || 3500);
  let progress = null;
  const changed = () => g.dispatchEvent(new CustomEvent('cm-busy'));
  const save = (blob, name) => g.SlopUI.download(blob, name);

  function name(ext) {
    const d = app.design, base = (d.title || 'calendar').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'calendar';
    return `${base}-${d.year}-${d.layout}.${ext}`;
  }

  const script = (global, src) => (g[global] ? Promise.resolve() : new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => res();
    s.onerror = () => { s.remove(); rej(new Error('Could not load ' + src)); };
    document.head.append(s);
  }));

  async function pdf() {
    progress = 0; changed();
    try {
      const pages = await app.pages({ dpi: 300 });
      const d = app.design;
      const made = await g.SlopPagePdf.build(pages.map((p) => p.page), { bleed: d.bleed, marks: d.marks, lang: app.lang(), title: d.title || name('pdf').replace(/\.pdf$/, ''),
        onProgress: (f) => { progress = f; changed(); } });
      let blob = new Blob([made.bytes], { type: 'application/pdf' });
      if (app.watermark.on) await app.watermarkUI.load();   // never a file without the mark that is switched on
      if (app.watermark.on && app.watermark.spec) {
        blob = await g.SlopWatermark.apply(new File([blob], name('pdf'), { type: 'application/pdf' }), app.watermark.spec, {});
      }
      return { blob, pages: pages.length, missing: made.missing };
    } finally { progress = null; changed(); }
  }

  const guard = async (work) => {
    if (progress !== null) return null;
    try { return await work(); } catch (e) { console.error(e); toast(t('calendar-maker.done.failed', { why: e.message }), 7000); return null; }
  };
  const report = (r) => {
    if (r.missing.length) toast(t('calendar-maker.done.missing', { chars: r.missing.slice(0, 12).join(' ') }), 7000);
    else toast(t('calendar-maker.done.pdf', { n: r.pages }));
  };

  const download = () => guard(async () => { const r = await pdf(); save(r.blob, name('pdf')); report(r); return r; });
  const print = () => guard(async () => {
    const r = await pdf();
    g.SlopPrint.open({ title: app.design.title || t('calendar-maker.sec.calendar'), blob: r.blob });
    return r;
  });

  const png = () => guard(async () => {
    const pages = await app.pages({ dpi: 300 });
    const d = app.design, files = [];
    if (app.watermark.on) await app.watermarkUI.load();
    progress = 0; changed();
    try {
      // a very large sheet at 300 dpi is more than a canvas holds: at most 30 million pixels a page
      const dpiFor = (p) => Math.min(300, Math.floor(25.4 * Math.sqrt(30e6 / ((p.w + 2 * d.bleed) * (p.h + 2 * d.bleed)))));
      for (let i = 0; i < pages.length; i++) {
        const c = await g.SlopPageScreen.canvas(pages[i].page, { dpi: dpiFor(pages[i].page), bleed: d.bleed });
        if (app.watermark.on && app.watermark.spec) {
          await g.SlopWatermark.ready(app.watermark.spec);
          g.SlopWatermark.draw(c.getContext('2d'), c.width, c.height, app.watermark.spec, { page: i + 1, pages: pages.length });
        }
        const blob = await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('The picture is too large for this browser'))), 'image/png'));
        files.push({ name: name('png').replace(/\.png$/, `-${String(i + 1).padStart(2, '0')}.png`), blob });
        progress = (i + 1) / pages.length; changed();
      }
    } finally { progress = null; changed(); }
    if (files.length === 1) { save(files[0].blob, files[0].name.replace(/-01\.png$/, '.png')); return 1; }
    await script('SlopZip', '../shared/backup/zip.js');
    const entries = await Promise.all(files.map(async (f) => ({ name: f.name, data: new Uint8Array(await f.blob.arrayBuffer()) })));
    save(await g.SlopZip.zip(entries), name('zip'));
    return files.length;
  });

  /** The days of the months shown that carry a holiday, a faith day or an own date, as all-day events. */
  const ics = () => guard(async () => {
    await script('SlopRecur', '../shared/calendar/rrule.js');
    await script('SlopIcs', '../shared/calendar/ics.js');
    const d = app.design, months = g.SlopDates.months(d.year, d.start, d.count), last = months[months.length - 1];
    const from = g.SlopDates.key(d.year, d.start, 1), to = g.SlopDates.key(last.y, last.m, g.SlopDates.daysIn(last.y, last.m));
    const zone = g.SlopTime.deviceZone(), lang = app.lang();
    const items = await g.SlopHolidays.collect({ from, to, countries: d.countries, observances: d.observances, sets: d.sets, extras: d.extras.filter((x) => x !== 'moon'), zone });
    const meta = await g.SlopHolidays.index();
    const countryLang = Object.fromEntries(d.countries.map((c) => [c.cc, (meta.countries[c.cc] || {}).l || '']));
    const days = g.CalMarks.build(items, d, { lang, from, to, countryLang });
    const events = [];
    for (const [date, info] of [...days].sort()) for (const m of info.list) events.push({ uid: `${date}-${events.length}@calendar`, title: m.text, allDay: true, startDay: date, endDay: date, tz: zone });
    if (!events.length) { toast(t('calendar-maker.date.none_found')); return 0; }
    save(new Blob([g.SlopIcs.build(events, { name: d.title || t('calendar-maker.sec.holidays') })], { type: 'text/calendar' }), name('ics'));
    return events.length;
  });

  function saveDesign() {
    const file = { app: 'calendar-maker', v: 1, design: app.design, watermark: app.watermark };
    save(new Blob([JSON.stringify(file, null, 1)], { type: 'application/json' }), name('calendar.json'));
  }
  async function openDesign(file) {
    let data = null;
    try { data = JSON.parse(await file.text()); } catch (e) { data = null; }
    if (!data || data.app !== 'calendar-maker' || !data.design) throw new Error(t('calendar-maker.done.bad_design'));
    if (data.watermark) {
      await app.watermarkUI.load();
      const spec = data.watermark.spec ? g.SlopWatermarkSpec.normalize(data.watermark.spec) : null;
      app.setWatermark({ on: !!data.watermark.on && !!spec, spec });
      app.watermarkUI.refresh();
    }
    app.set(data.design);
    toast(t('calendar-maker.done.design_opened'));
    return true;
  }

  const openInItems = () => g.SlopOuttake.items({ get: async () => (await pdf()).blob, name: () => name('pdf'), type: 'application/pdf', from: 'calendar-maker' });

  app.out = { pdf, download, print, png, ics, saveDesign, openDesign, name, openInItems, busy: () => progress };
})(window);
