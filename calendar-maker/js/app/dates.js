/* Slop Calendar Maker: the person's own dates (birthdays, holidays of their own, deadlines): added one at a time, read
 * from an .ics file, or taken from the events kept by Slop Calendar in this browser. Classic script.
 *   CalApp.dates = { build() -> element, ask(), add(list) -> number, importIcs(file) -> Promise<number>, fromApp() } */
(function (g) {
  'use strict';
  const app = g.CalApp;
  const toast = (m) => g.SlopUI.toast(m, 3500);
  const t = (k, v) => g.SlopI18n.t(k, v);

  /** Adds events, leaving out the ones already there. Returns how many were new. */
  function add(list) {
    const have = new Set(app.design.events.map((e) => e.date + '|' + e.text));
    const fresh = list.filter((e) => e && e.date && String(e.text || '').trim() && !have.has(e.date + '|' + String(e.text).trim()));
    if (!fresh.length) return 0;
    const before = app.design.events.length;
    app.set({ events: [...app.design.events, ...fresh].sort((a, b) => (a.date < b.date ? -1 : 1)) });
    return app.design.events.length - before;
  }
  const remove = (i) => app.set({ events: app.design.events.filter((_, k) => k !== i) });

  function ask() {
    const { el, field } = app.fields;
    const date = el('input', { class: 'sui-input', type: 'date', value: `${app.design.year}-01-01` });
    const what = el('input', { class: 'sui-input', type: 'text', maxlength: 120, autocomplete: 'off' });
    const yearly = el('input', { type: 'checkbox', checked: true });
    const color = el('input', { class: 'cm-color', type: 'color', value: '#0b63c5' });
    let colored = false;
    color.addEventListener('input', () => { colored = true; });
    const done = () => {
      if (!g.CalDesign.realDate(date.value) || !what.value.trim()) { toast(t('calendar-maker.date.invalid')); return false; }
      add([{ date: date.value, text: what.value.trim(), yearly: yearly.checked, color: colored ? color.value : '' }]);
      return true;
    };
    const dlg = g.SlopUI.dialog({ title: t('calendar-maker.date.add'), cls: 'cm-dlg',
      body: el('div', { class: 'cm-form' }, field(t('calendar-maker.date.date'), date), field(t('calendar-maker.date.what'), what),
        el('label', { class: 'cm-check' }, yearly, el('span', {}, t('calendar-maker.date.yearly'))), field(t('calendar-maker.date.color'), color)),
      buttons: [{ label: t('menu.cancel') }, { label: t('calendar-maker.date.ok'), primary: true, act: () => done() }] });
    what.addEventListener('keydown', (e) => { if (e.key === 'Enter' && done()) dlg.close(true); });
    what.focus();
  }

  const loaded = new Set();
  const script = (global, src) => (g[global] || loaded.has(src) ? Promise.resolve() : new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => { loaded.add(src); res(); };
    s.onerror = () => { s.remove(); rej(new Error('Could not load ' + src)); };
    document.head.append(s);
  }));
  /** An event of the calendar store or of an .ics file as own dates: one a day for an event over several days. */
  function fromEvent(e) {
    const zone = g.SlopTime.deviceZone();
    const first = e.allDay ? e.startDay : g.SlopTime.parts(e.start, zone).day;
    const last = e.allDay ? e.endDay || first : first;
    if (!first) return [];
    const yearly = e.freq === 'yearly';
    const out = [];
    for (let day = first; day <= last && out.length < 62; day = g.SlopDates.add(day, 1)) out.push({ date: day, text: e.title || '', yearly, color: '' });
    return out;
  }
  const report = (n) => toast(n ? t('calendar-maker.date.added', { n }) : t('calendar-maker.date.none_found'));

  async function importIcs(file) {
    await script('SlopRecur', '../shared/calendar/rrule.js');
    await script('SlopIcs', '../shared/calendar/ics.js');
    const n = add(g.SlopIcs.parse(await file.text()).events.flatMap(fromEvent));
    report(n);
    return n;
  }
  async function fromApp() {
    // the record store of the business apps, loaded only when asked for
    // (the same list, in the same order, as Slop Calendar's own page: the store checks a record with the billing rules)
    for (const file of ['money', 'barcode', 'schema-checks', 'schema-defs', 'schema', 'currency', 'store', 'numbering', 'fx', 'ledger', 'stock', 'billing']) {
      await script('', `../shared/data/${file}.js`);
    }
    const r = await g.SlopData.store.list('events');
    if (!r.ok) throw new Error(r.message);
    report(add(r.value.flatMap(fromEvent)));
  }

  function build() {
    const { el, bound } = app.fields;
    const list = el('ul', { class: 'cm-dates' });
    let shape = null;
    bound(() => {
      const events = app.design.events, now = JSON.stringify(events);
      if (now === shape) return;
      shape = now;
      list.replaceChildren(...events.slice(0, 60).map((e, i) => el('li', {},
        el('span', { class: 'cm-date' }, e.date), el('span', { class: 'cm-date-text' }, e.text),
        el('button', { type: 'button', class: 'cm-x', 'aria-label': t('calendar-maker.date.remove', { name: e.text }), title: t('calendar-maker.date.remove', { name: e.text }), onclick: () => remove(i) }, '×'))),
      events.length > 60 ? el('li', { class: 'sf-note' }, t('calendar-maker.date.more', { n: events.length - 60 })) : '');
    });
    const button = (label, fn) => el('button', { type: 'button', class: 'sui-btn', onclick: fn }, t(label));
    return el('div', {}, list, el('div', { class: 'cm-buttons' },
      button('calendar-maker.date.add', ask),
      button('calendar-maker.date.import', () => g.SlopIntake.pick({ to: 'calendar-maker', accept: '.ics,text/calendar', multiple: false })),
      button('calendar-maker.date.from_app', () => fromApp().catch((e) => toast(t('calendar-maker.done.failed', { why: e.message })))),
      button('calendar-maker.date.clear', () => app.set({ events: [] }))));
  }

  app.dates = { build, ask, add, importIcs, fromApp };
})(window);
