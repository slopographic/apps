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

test('a week page heads each day with its whole weekday and date, on any paper, in any language, at any size', () => {
  const second = (k) => 'Second ' + k.slice(5);
  for (const lang of ['en-GB', 'fi-FI', 'pt-BR', 'de-DE', 'ja-JP']) for (const orient of ['portrait', 'landscape']) for (const paper of ['A4', 'A6']) {
    for (const more of [{}, { text: 'l' }, { numberSize: 220 }]) {
      const list = pages({ layout: 'week', start: 9, count: 1, orient, paper, ...more }, lang, new Map(), { second });
      const date = new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date('2027-09-15T12:00:00Z'));
      const on = list.flatMap(texts).filter((o) => o.s.endsWith(' ' + date));
      assert.ok(on.length >= 1, `${lang} ${orient} ${paper} ${JSON.stringify(more)}`);
      assert.ok(list.flatMap(words).every((s) => !s.includes('…')));
      assert.ok(on[0].size >= 1.4, 'readable: ' + on[0].size);
      assert.equal(new Set(list.flatMap(texts).filter((o) => o.bold && o.s.includes(' ')).map((o) => o.size)).size, 1, 'one size in every box');
    }
  }
});

test('the week of 1 January is US week 1 on month and week pages, whatever day weeks start on; no number when they are off', () => {
  for (const year of [2026, 2027, 2028, 2029, 2033]) for (const weekStart of [0, 1, 6]) {
    const [week] = pages({ year, layout: 'week', weekStart, weekNums: 'us', count: 1 });
    const jan = new Date(Date.UTC(year, 0, 1)).getUTCDay(), column = (jan - weekStart + 7) % 7;
    // the week shown belongs to the US week that holds its middle day: with 1 January late in it, still the old year's
    const mid = new Date(Date.UTC(year, 0, 1 - column + 3)), sunday = new Date(Date.UTC(year, 0, 1 - jan));
    if (mid < sunday) continue;
    const number = mid - sunday < 7 * 864e5 ? 1 : 2;
    assert.ok(words(week).includes('#' + number), `${year} from ${weekStart}: ${words(week).filter((s) => s[0] === '#')}`);
    const [month] = pages({ year, weekStart, weekNums: 'us', count: 1, mini: false, adjacent: false });
    const numbers = texts(month).filter((o) => /^\d+$/.test(o.s)), left = Math.min(...numbers.map((o) => o.x));
    assert.deepEqual(numbers.filter((o) => o.x === left).slice(0, 3).map((o) => +o.s), [number, number + 1, number + 2], `${year} from ${weekStart}`);
  }
  const off = pages({ layout: 'week', count: 1 });
  assert.ok(off.every((p) => words(p).every((s) => !s.includes('#')) && !p.label.includes('#')));
  assert.ok(words(pages({ layout: 'week', count: 1, weekNums: 'iso' })[0]).includes('#53'));
});

test('looking at the weeks does not cut a two-year calendar down to one', () => {
  const week = design({ layout: 'week', count: 24 });
  assert.equal(Build.pages(week, { lang: 'en-GB', days: new Map() }).length, 53);
  assert.equal(Design.normalize({ ...week, layout: 'month' }).count, 24);
  assert.ok(Build.range(week).to < '2028-03-01');
});
