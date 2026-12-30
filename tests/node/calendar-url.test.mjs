// The calendar's settings in the address, and the size of its date numbers.
// Covers: calendar-maker/js/app/url.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Design = require('../../calendar-maker/js/core/design.js');
const Url = require('../../calendar-maker/js/app/url.js');
const Build = require('../../calendar-maker/js/layouts/build.js');
const design = (more) => Design.normalize({ ...Design.defaults(), year: 2027, ...more });

test('the address holds the changed settings and nothing a person typed', () => {
  assert.equal(Url.pack(Design.defaults()), '');
  const d = design({ layout: 'list', numberSize: 150, title: 'Berg family', renames: 'May = Ours', columns: ['Anna', 'Ben'], events: [{ date: '2027-01-02', text: 'Secret' }] });
  const hash = Url.pack(d), shown = decodeURIComponent(hash);
  assert.match(shown, /"layout":"list"/);
  assert.doesNotMatch(shown, /Berg|Ours|Anna|Secret/);
  const back = design(Url.unpack(hash, design({ columns: ['Anna', 'Ben'] })));
  assert.deepEqual([back.layout, back.numberSize, back.columns], ['list', 150, ['Anna', 'Ben']]);
  assert.equal(design(Url.unpack(hash, Design.defaults())).columns.length, 2);
  assert.equal(design(Url.unpack('', d)).layout, 'month');   // back to the start of the history
  assert.equal(Url.unpack('#c=%7Bbroken', d), null);
  assert.equal(Url.unpack('#section', d), null);
});

test('a larger date size draws larger date numbers in every layout', () => {
  for (const layout of Design.LAYOUTS) {
    const biggest = (numberSize) => {
      const [page] = Build.pages(design({ layout, numberSize, art: '' }), { lang: 'en-GB', days: new Map() });
      return page.page.ops.filter((o) => o.t === 'text' && /(^|\s)15(\s|$)/.test(o.s)).reduce((m, o) => Math.max(m, o.size), 0);
    };
    if (layout === 'week') continue;
    assert.ok(biggest(160) > biggest(100), layout);
    assert.ok(biggest(100) > biggest(60), layout);
  }
});

test('Sundays are the red day, Saturdays only when asked; the list writes one readable line a day', () => {
  const page = (more, lang = 'sv-SE') => Build.pages(design({ art: '', countries: [{ cc: 'SE' }], ...more }), { lang, days: new Map() })[0].page;
  const fill = (p, s) => p.ops.filter((o) => o.t === 'text' && o.s === s).pop().fill;
  const usual = fill(page({ mini: false }), '6');   // Wednesday 6 January
  assert.equal(fill(page({ mini: false }), '9'), usual);   // Saturday
  assert.notEqual(fill(page({ mini: false }), '10'), usual);   // Sunday
  assert.notEqual(fill(page({ mini: false, redSaturday: true }), '9'), usual);
  assert.equal(fill(page({ mini: false, redWeekend: false }), '10'), usual);
  const list = page({ layout: 'list' });
  const days = list.ops.filter((o) => o.t === 'text' && /^(mån|tis|ons|tors|fre|lör|sön)/i.test(o.s));
  assert.equal(days.length, 31);
  assert.ok(days.every((o) => o.size >= 2.8), 'at least 8 pt on A4: ' + Math.min(...days.map((o) => o.size)));
});

test('a named day in the list has its name under the weekday, not beside it', () => {
  const days = new Map([['2027-06-06', { off: true, moon: null, list: [{ text: 'Nationaldagen', kind: 'public', color: '' }] }]]);
  const june = Build.pages(design({ layout: 'list', art: '', start: 6, count: 1 }), { lang: 'sv-SE', days })[0].page;
  const name = june.ops.find((o) => o.t === 'text' && o.s === 'Nationaldagen');
  const weekday = june.ops.filter((o) => o.t === 'text' && /^sön/i.test(o.s)).find((o) => o.x === name.x && o.y < name.y && name.y - o.y < name.size * 1.6);
  assert.ok(weekday, 'the weekday sits just above the name');
  assert.ok(name.size >= 2.6, 'still readable: ' + name.size);
});

test('red days are bold too, so they stand out printed in grey', () => {
  const days = new Map([['2027-01-06', { off: true, moon: null, list: [{ text: 'Trettondedag jul', kind: 'public', color: '' }] }]]);
  for (const layout of ['month', 'list']) {
    const page = Build.pages(design({ layout, art: '', mini: false, grey: true, count: 1 }), { lang: 'sv-SE', days })[0].page;
    const bold = (s) => !!page.ops.filter((o) => o.t === 'text' && o.s === s).pop().bold;
    assert.deepEqual([bold('6'), bold('10'), bold('9'), bold('12')], [true, true, false, false], layout);
    assert.equal(bold('Trettondedag jul'), true, layout);
  }
});
