// Covers: calendar-maker/js/layouts/common.js, calendar-maker/js/layouts/year.js, calendar-maker/js/layouts/planner.js,
// calendar-maker/js/layouts/week.js, calendar-maker/js/layouts/month.js, calendar-maker/js/layouts/list.js, calendar-maker/js/core/design.js
// What a printed page must always say: its year, whole dates, the same week number everywhere, words in the right form.
// Run with: node --test tests/node/calendar-layouts.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Design = require('../../calendar-maker/js/core/design.js');
const Build = require('../../calendar-maker/js/layouts/build.js');

const design = (more) => Design.normalize({ year: 2027, art: '', ...more });
const pages = (more, lang = 'en-GB', days = new Map(), env = {}) => Build.pages(design(more), { lang, days, ...env });
const texts = (p) => p.page.ops.filter((o) => o.t === 'text');
const words = (p) => texts(p).map((o) => o.s);

test('year, planner and wall planner pages say their year beside a title, however long', () => {
  for (const layout of ['year', 'planner', 'linear']) for (const paper of ['A4', 'A6']) {
    for (const title of ['The Smiths', 'The Smiths and the Joneses of Little Puddleton on the Marsh, their family year']) {
      const both = pages({ layout, paper, title, count: 24, perPage: 12 });
      assert.equal(both.length, 2);
      both.forEach((p, i) => assert.ok(words(p).some((s) => /^The Smiths/.test(s) && s.endsWith(String(2027 + i))), `${layout} ${paper}: ${words(p)[0]}`));
      assert.ok(both[1].label.includes('2028'));
    }
    assert.ok(words(pages({ layout, paper, title: 'Our 2027' })[0]).includes('Our 2027'), 'not twice');
    assert.ok(words(pages({ layout, paper })[0]).includes('2027'));
  }
});
