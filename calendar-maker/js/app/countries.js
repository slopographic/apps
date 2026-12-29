/* Slop Calendar Maker: which countries' holidays are shown. The chosen ones with their regions in the panel, and a dialog
 * to search all of them. Classic script.  CalApp.countries = { build() -> element, pick() -> Promise, add(cc, region) } */
(function (g) {
  'use strict';
  const app = g.CalApp, H = g.SlopHolidays, MAX = 8;
  let meta = null;
  const chosen = (cc) => app.design.countries.some((c) => c.cc === cc);
  const toast = (m) => g.SlopUI.toast(m, 3500);

  async function add(cc, region) {
    const { t } = app.fields;
    meta = meta || (await H.index());
    const code = String(cc || '').toUpperCase();
    if (!meta || !meta.countries[code]) return false;
    const others = app.design.countries.filter((c) => c.cc !== code);
    if (others.length >= MAX) { toast(t('calendar-maker.hol.max', { n: MAX })); return false; }
    const known = meta.countries[code].s || {};
    app.set({ countries: [...others, { cc: code, region: region && known[region] ? region : '' }] });
    return true;
  }
  const remove = (cc) => app.set({ countries: app.design.countries.filter((c) => c.cc !== cc) });

  async function pick() {
    const { el, t } = app.fields;
    meta = meta || (await H.index());
    if (!meta) { toast(t('calendar-maker.done.failed', { why: 'vendor/holidays' })); return; }
    const all = Object.keys(meta.countries).map((cc) => [cc, app.countryName(cc)]).sort((a, b) => a[1].localeCompare(b[1], g.SlopI18n.get()));
    const list = el('div', { class: 'cm-countries' }, all.map(([cc, name]) => {
      const box = el('input', { type: 'checkbox', value: cc, checked: chosen(cc), onchange: () => { if (box.checked) add(cc).then((ok) => { if (!ok) box.checked = false; }); else remove(cc); } });
      return el('label', { class: 'cm-check', 'data-name': (name + ' ' + cc).toLocaleLowerCase() }, box, el('span', {}, name));
    }));
    const search = el('input', { class: 'sui-input', type: 'search', placeholder: t('calendar-maker.hol.search'), 'aria-label': t('calendar-maker.hol.search'), autocomplete: 'off',
      oninput: () => { const q = search.value.trim().toLocaleLowerCase(); for (const row of list.children) row.hidden = !!q && !row.dataset.name.includes(q); } });
    g.SlopUI.dialog({ title: t('calendar-maker.hol.pick_title'), cls: 'cm-dlg', body: el('div', { class: 'cm-pick' }, search, list), buttons: [{ label: t('menu.ok'), primary: true }] });
    search.focus();
  }

  function build() {
    const { el, t, bound } = app.fields;
    const host = el('div', { class: 'cm-chips' });
    let shape = '';
    const paint = () => {
      const now = JSON.stringify([app.design.countries, !!meta]);
      if (now === shape) return;
      shape = now;
      if (!app.design.countries.length) { host.replaceChildren(el('p', { class: 'sf-note' }, t('calendar-maker.hol.none'))); return; }
      if (!meta) H.index().then((m) => { meta = m; if (m) paint(); });
      host.replaceChildren(...app.design.countries.map((c) => {
        const name = app.countryName(c.cc), regions = meta && meta.countries[c.cc] && meta.countries[c.cc].s;
        const region = regions ? el('select', { class: 'sui-input', 'aria-label': t('calendar-maker.hol.region', { name }),
          onchange: () => app.set({ countries: app.design.countries.map((x) => (x.cc === c.cc ? { cc: x.cc, region: region.value } : x)) }) },
          el('option', { value: '' }, t('calendar-maker.hol.region_all')),
          Object.entries(regions).sort((a, b) => a[1].localeCompare(b[1])).map(([code, label]) => el('option', { value: code }, label))) : null;
        if (region) region.value = c.region;
        return el('div', { class: 'cm-chip' }, el('span', { class: 'cm-chip-name' }, name),
          el('button', { type: 'button', class: 'cm-x', 'aria-label': t('calendar-maker.hol.remove', { name }), title: t('calendar-maker.hol.remove', { name }), onclick: () => remove(c.cc) }, '×'), region);
      }));
    };
    bound(paint);
    return el('div', {}, host, el('button', { type: 'button', class: 'sui-btn cm-wide', onclick: pick }, t('calendar-maker.hol.add')));
  }

  app.countries = { build, pick, add, remove };
})(window);
