/* Slop Calendar Maker: the page. Header, the pages in the middle with the layout chooser above them, the settings on the
 * right (shared/frame), files coming in through the one intake (pictures, .ics, a saved design), printing through the
 * shared dialog. Classic script, last of the app's scripts. */
(function (g) {
  'use strict';
  const app = g.CalApp, $ = (id) => document.getElementById(id);
  const t = (k, v) => g.SlopI18n.t(k, v);
  const toast = (m) => g.SlopUI.toast(m, 4000);
  let bar = null, timer = 0;

  const actions = () => [
    { id: 'open', label: t('calendar-maker.act.open_design'), icon: 'open', onClick: () => g.SlopIntake.pick({ to: 'calendar-maker', accept: '.json,application/json', multiple: false }) },
    { id: 'print', label: t('calendar-maker.act.print'), icon: 'print', onClick: () => app.out.print() },
    { id: 'pdf', label: t('calendar-maker.act.pdf'), icon: 'download', primary: true, onClick: () => app.out.download() },
  ];
  const menu = () => [
    { id: 'undo', label: t('calendar-maker.act.undo'), icon: 'undo', onClick: () => app.undo() },
    { id: 'png', label: t('calendar-maker.act.png'), onClick: () => app.out.png() },
    { id: 'ics', label: t('calendar-maker.act.ics'), onClick: () => app.out.ics() },
    { separator: true },
    { id: 'save', label: t('calendar-maker.act.save_design'), icon: 'save', onClick: () => app.out.saveDesign() },
    g.SlopOuttake && g.SlopHub ? { id: 'send', label: t('calendar-maker.act.open_in'), onClick: () => g.SlopUI.menu(app.out.openInItems(), g.innerWidth - 260, 56) } : null,
    { separator: true },
    { id: 'new', label: t('calendar-maker.act.new'), onClick: () => newDesign() },
  ].filter(Boolean);

  async function newDesign() {
    if (await g.SlopUI.confirm(t('calendar-maker.ask.new_title'), t('calendar-maker.ask.new_text'))) app.reset();
  }

  function layouts() {
    const host = $('cm-layouts');
    host.setAttribute('aria-label', t('calendar-maker.layout.label'));
    host.replaceChildren(...g.CalDesign.LAYOUTS.map((id) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sui-btn';
      b.dataset.layout = id;
      b.textContent = t('calendar-maker.layout.' + id);
      b.setAttribute('aria-pressed', String(app.design.layout === id));
      b.addEventListener('click', () => app.set({ layout: id }));
      return b;
    }));
    $('cm-zoom-in').setAttribute('aria-label', t('calendar-maker.view.zoom_in'));
    $('cm-zoom-out').setAttribute('aria-label', t('calendar-maker.view.zoom_out'));
  }

  const draw = () => { clearTimeout(timer); timer = setTimeout(() => app.preview.render(), 40); };

  /** One file from the intake: a picture for the next empty month, dates, or a whole design. */
  async function takeFile(file) {
    const name = (file.name || '').toLowerCase();
    if (name.endsWith('.json') || file.type === 'application/json') { await app.out.openDesign(file); return true; }
    if (name.endsWith('.ics') || file.type === 'text/calendar') { await app.dates.importIcs(file); return true; }
    if (/\.(csv|tsv|txt)$/.test(name) || /^text\/(csv|plain|tab-separated-values)/.test(file.type)) return app.dates.importList(file);
    if (!(await app.addPhotos([file]))) throw new Error(t('calendar-maker.done.failed', { why: file.name }));
    if (app.design.photo === 'none') app.set({ photo: 'top' });
    return true;
  }

  /** A first visit starts with the holidays of the country the browser's language names (sv-SE: Sweden). */
  async function homeCountry() {
    const region = [g.navigator.language, ...(g.navigator.languages || [])].map((l) => (String(l).match(/-([A-Z]{2})$/) || [])[1]).find(Boolean);
    const meta = region ? await g.SlopHolidays.index().catch(() => null) : null;
    if (meta && meta.countries[region]) app.set({ countries: [{ cc: region }] }, { undo: false });
  }

  /** ?layout=year&year=2028&country=SE,NO&paper=A3&style=sea, the links other pages use to open a ready design. */
  function fromUrl() {
    const q = new URLSearchParams(g.location.search), patch = {};
    const look = g.CalPresets.LIST.find((l) => l.id === q.get('style'));
    if (look) Object.assign(patch, look.patch);
    for (const key of ['layout', 'year', 'paper', 'lang']) if (q.get(key)) patch[key] = q.get(key);
    if (q.get('country')) patch.countries = q.get('country').split(',').map((c) => ({ cc: c.split('-')[0], region: c.split('-')[1] || '' }));
    if (Object.keys(patch).length) app.set(patch, { undo: false });
  }

  function words() {
    bar.setSubtitle(t('calendar-maker.app.subtitle'));
    bar.setActions(actions());
    bar.setMenu(menu());
    layouts();
    app.panel.build();
    draw();
  }

  async function boot() {
    bar = g.SlopAppBar.mount($('cm-bar'), { home: '../', title: 'Slop Calendar Maker', subtitle: t('calendar-maker.app.subtitle'), actions: actions(), menu: menu() });
    if (!(await app.restore())) await homeCountry();
    fromUrl();
    g.CalUrl.start(app);
    app.preview.mount();
    g.SlopFrame.mount($('cm-main'), { view: $('cm-view'), panel: $('cm-panel'), phone: '(max-width: 900px)', panelLabel: 'calendar-maker.app.settings',
      storageKey: 'calendar-maker', command: false, phoneButton: false, width: 340, min: 300, max: 480 });
    layouts();
    app.panel.build();

    g.SlopIntake.register({ id: 'calendar-maker', limit: 24, driveAccept: ['image/*', 'text/calendar', 'application/json', 'text/csv', 'text/plain'],
      accept: { types: ['image/*', 'text/calendar', 'application/json', 'text/csv', 'text/plain'], exts: ['.ics', '.json', '.heic', '.csv', '.tsv', '.txt'], noun: 'calendar-maker.app.noun' },
      process: (file) => takeFile(file) });
    g.SlopIntake.dropTarget($('cm-view'), { to: 'calendar-maker' });

    app.on((what) => {
      if (what === 'design') { app.panel.sync(); for (const b of $('cm-layouts').children) b.setAttribute('aria-pressed', String(app.design.layout === b.dataset.layout)); }
      if (what === 'photos') app.panel.sync();
      draw();
    });
    g.addEventListener('cm-busy', () => app.panel.footer());
    g.SlopI18n.on(words);
    if (g.SlopPrint) g.SlopPrint.register('calendar-maker', async () => { const r = await app.out.pdf(); return { title: app.design.title || t('calendar-maker.sec.calendar'), blob: r.blob }; });
    if (app.watermark.on) await app.watermarkUI.load().catch((e) => toast(e.message));
    await app.preview.render();
    if (g.SlopHub) g.SlopHub.register('calendar-maker');
    g.SlopIntake.launch({ to: 'calendar-maker' });
    app.ready = true;
  }

  boot().catch((e) => { console.error(e); toast(t('calendar-maker.app.boot_failed', { why: e.message })); });
})(window);
