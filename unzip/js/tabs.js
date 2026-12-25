/* Slop Unzip: the tabs over the list, one per open archive and one for the new ZIP, shown when there is more than one
 * (role=tablist: Left and Right move between tabs, Home and End, Delete closes the tab in hand; a × beside each).
 * Classic script; sets window.SlopUnzip.tabs: mount(el), render(). */
(function (g) {
  'use strict';
  const U = (g.SlopUnzip = g.SlopUnzip || {}), D = U.docs, { t, el } = U.util;
  let host = null;
  function render() {
    if (!host) return;
    const all = D.all(), cur = D.active();
    host.hidden = all.length < 2 && !(all[0] && all[0].kind === 'pack');
    host.replaceChildren(...all.map((d) => {
      const on = d === cur, label = d.kind === 'pack' ? t('unzip.pack.tab_n', { n: d.pack.items.length }) : d.title;
      const tab = el('button', { type: 'button', role: 'tab', class: 'uz-tab' + (d.kind === 'pack' ? ' is-pack' : ''), id: 'uz-tab-' + d.id, 'aria-selected': String(on),
        tabindex: on ? '0' : '-1', title: label, 'data-doc': d.id }, el('span', { class: 'uz-tab-name' }, label));
      const x = el('button', { type: 'button', class: 'uz-tab-x', tabindex: '-1', 'aria-label': t('unzip.app.close_name', { name: label }), title: t('unzip.app.close_name', { name: label }), 'data-close': d.id }, '×');
      return el('div', { class: 'uz-tabw' + (on ? ' is-on' : ''), role: 'presentation' }, tab, x);   // the × beside the tab, not in it (Delete closes from the keyboard)
    }));
  }
  function mount(node) {
    host = node;
    host.addEventListener('click', (e) => {
      const x = e.target.closest('[data-close]'), tab = e.target.closest('[data-doc]');
      const doc = (id) => D.all().find((d) => d.id === id);
      if (x) { e.stopPropagation(); U.actions.closeTab(doc(x.dataset.close)); return; }
      if (tab) D.activate(doc(tab.dataset.doc));
    });
    host.addEventListener('keydown', (e) => {
      const all = D.all(), i = all.indexOf(D.active());
      if (i < 0) return;
      let j = -1;
      if (e.key === 'ArrowRight') j = (i + 1) % all.length; else if (e.key === 'ArrowLeft') j = (i - 1 + all.length) % all.length;
      else if (e.key === 'Home') j = 0; else if (e.key === 'End') j = all.length - 1;
      else if (e.key === 'Delete') { e.preventDefault(); U.actions.closeTab(all[i]); return; }
      if (j < 0) return;
      e.preventDefault();
      D.activate(all[j]);
      const b = g.document.getElementById('uz-tab-' + all[j].id);
      if (b) b.focus();
    });
    D.on((what) => { if (what === 'tabs' || what === 'tree') render(); });
  }
  U.tabs = { mount, render };
})(window);
