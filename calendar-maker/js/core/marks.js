// What each day carries, ready to draw: holidays, faith days, other days, moon phases and the person's own dates, each
// named in the right language and with same-named entries of one day joined. Pure; also module.exports. window.CalMarks:
//   build(items, design, { lang, from, to, countryLang }) -> Map(dateKey -> { off, moon, list: [{ text, kind, color, approx }] })
//       items: SlopHolidays.collect(); countryLang: { SE: 'sv', … } the country's own language
//       off: a public holiday of one of the chosen countries. kind: public own faith observance day season
(function (root, factory) {
  const need = (global, file) => root[global] || (typeof require === 'function' ? require(file) : null);
  const api = factory(need('SlopDates', '../../../shared/calendar/grid.js'), need('CalDesign', './design.js'));
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.CalMarks = api;
})(typeof window !== 'undefined' ? window : globalThis, function (D, Design) {
  'use strict';
  const ORDER = { public: 0, own: 1, faith: 2, observance: 3, day: 4, season: 5 };
  const primary = (tag) => String(tag || '').split(/[-_]/)[0].toLowerCase();

  function nameOf(item, design, lang, countryLang) {
    const mine = primary(lang);
    if (item.cc) {
      const local = design.names === 'local' || (design.names === 'auto' && primary(countryLang && countryLang[item.cc]) === mine);
      return local && item.local ? item.local : item.en;
    }
    return mine === 'sv' && item.sv ? item.sv : item.en;
  }

  /** The person's own dates, a yearly one in every year of the range (29 February only in leap years). */
  function own(events, from, to) {
    const out = [];
    for (const e of events || []) {
      if (!e.yearly) { if (e.date >= from && e.date <= to) out.push(e); continue; }
      const { m, d, y: since } = D.parts(e.date);
      for (let y = Math.max(since, D.parts(from).y); y <= D.parts(to).y; y++) {
        if (d > D.daysIn(y, m)) continue;
        const date = D.key(y, m, d);
        if (date >= from && date <= to) out.push(Object.assign({}, e, { date }));
      }
    }
    return out;
  }

  function build(items, design, opts) {
    const { lang, from, to, countryLang } = opts;
    const days = new Map(), mine = Design.renameMap(design.renames);
    const day = (date) => { if (!days.has(date)) days.set(date, { off: false, moon: null, list: [] }); return days.get(date); };
    const put = (date, entry, cc) => {
      const list = day(date).list, key = entry.text.toLowerCase();
      const same = list.find((x) => x.text.toLowerCase() === key);
      if (!same) { list.push(Object.assign(entry, { cc: cc ? [cc] : [] })); return; }
      if (cc && !same.cc.includes(cc)) same.cc.push(cc);
      if (ORDER[entry.kind] < ORDER[same.kind]) same.kind = entry.kind;
      same.approx = same.approx && entry.approx;
    };
    for (const item of items || []) {
      if (item.date < from || item.date > to) continue;
      if (item.kind === 'moon') { day(item.date).moon = item.phase; continue; }
      if (item.kind === 'public') day(item.date).off = true;
      const name = nameOf(item, design, lang, countryLang);
      put(item.date, { text: mine.get(name.toLocaleLowerCase()) || name, kind: item.kind, color: '', approx: !!item.approx }, item.cc);
    }
    for (const e of own(design.events, from, to)) put(e.date, { text: e.text, kind: 'own', color: e.color, approx: false });
    const countries = new Set(design.countries.map((c) => c.cc));
    for (const value of days.values()) {
      value.list.sort((a, b) => ORDER[a.kind] - ORDER[b.kind]);
      for (const m of value.list) {   // with more than one country chosen, a name says whose it is unless all share it
        if (countries.size > 1 && m.cc.length && m.cc.length < countries.size) m.text += ` (${m.cc.join(', ')})`;
      }
    }
    return days;
  }

  return { build, own };
});
